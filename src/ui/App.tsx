import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Lightbulb, MapPinned, Plus, Users } from 'lucide-react';
import type { Op, Plan, PlanData, TripData } from '../domain/types';
import { fromBundle, readUpdate, toBundle } from '../data/bundle';
import { arrange } from '../domain/arrange';
import { blankPlan, newId } from '../domain/sample';
import { todayIndex } from '../domain/time';
import { change, useApp } from '../state/useApp';
import { useAutoUpdate } from '../state/useOffline';
import { CATEGORIES } from './categories';
import { DayBoard } from './DayBoard';
import { FamilyTab, JoinSheet, StartSheet } from './Family';
import { AddIcon, insideAnotherApp, isApple, useInstallOffer, isInstalled, Welcome } from './Invite';
import { inviteLink, readInvite, readName, withName } from '../data/family';
import { Header } from './Header';
import { MapTab } from './MapTab';
import { Overview } from './Overview';
import { PlanEdit, PlanView } from './PlanSheet';
import { TripSheet } from './TripSheet';

const TABS = [['plan', 'Plan', CalendarDays], ['map', 'Map', MapPinned], ['ideas', 'Ideas', Lightbulb], ['family', 'Family', Users]] as const;
type Tab = (typeof TABS)[number][0];
type Open = { kind: 'view'; id: string } | { kind: 'edit'; id: string; data: PlanData; isNew: boolean } | { kind: 'trip' } | { kind: 'start' } | { kind: 'join'; link: string } | null;
interface Toast { text: string; undo?: () => void }
const remember = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* not important */ } return null; };

export function App() {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef(0);
  const say = useCallback((text: string, undo?: () => void) => {
    clearTimeout(timer.current); setToast({ text, undo });
    timer.current = window.setTimeout(() => setToast(null), undo ? 7000 : 4000);
  }, []);
  const tell = useCallback((text: string) => say(text), [say]);
  const app = useApp(tell);
  useAutoUpdate();
  const { trip, plans, comments, me } = app;
  const [tab, setTab] = useState<Tab>('plan'), [day, setDay] = useState<number | null>(0), [over, setOver] = useState<number | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [invite, setInvite] = useState(() => readInvite(location.hash)), [icon, setIcon] = useState(false), installable = useInstallOffer();
  const [hint, setHint] = useState(() => remember('tc-hint') !== 'done');
  const scroller = useRef<HTMLElement>(null);
  const talk = useMemo(() => { const m = new Map<string, number>(); for (const c of comments) m.set(c.planId, (m.get(c.planId) ?? 0) + 1); return m; }, [comments]);

  useEffect(() => { // an invite opened while the app is already running
    const look = () => { const f = readInvite(location.hash); if (f) setInvite(f); };
    addEventListener('hashchange', look); return () => removeEventListener('hashchange', look);
  }, []);
  useEffect(() => { if (trip) { const i = todayIndex(trip); setDay(i >= 0 && i < trip.dayCount ? i : trip.isSample ? 1 : 0); } }, [trip?.id]);
  useEffect(() => { if (trip && day !== null && day >= trip.dayCount) setDay(trip.dayCount - 1); }, [trip?.dayCount, day]);
  useEffect(() => { if (tab !== 'plan' || day === null) scroller.current?.scrollTo(0, 0); }, [tab, day, trip?.id]);
  const gone = open?.kind === 'view' && app.ready && !plans.some((p) => p.id === open.id);
  useEffect(() => { if (gone) setOpen(null); }, [gone]);

  if (app.fatal) return <main className="blank"><h1>Your trips couldn't be opened</h1><p>Close the app and open it again. Nothing has been deleted.</p></main>;
  if (!app.ready) return <main className="blank" aria-busy="true" />;

  // An iPhone icon made from an invite opens with that invite every time, so one already used or turned down is ignored.
  const used = (code: string) => { remember('tc-invite', code); setInvite(null); if (!(isApple && isInstalled())) history.replaceState(null, '', location.pathname + location.search); };
  /** The address must hold the invite while the icon is being made. */
  const getApp = (link: string) => { history.replaceState(null, '', link); setIcon(true); };
  const asked = invite && app.family?.code !== invite.code && !(isInstalled() && remember('tc-invite') === invite.code);
  if (icon && app.family) return <AddIcon onBack={() => { setIcon(false); history.replaceState(null, '', location.pathname + location.search); }} />;
  if (asked && !app.family && !app.trips.some((t) => !t.isSample)) return <Welcome app={app} family={invite} known={readName(location.hash)} onSkip={() => used(invite.code)} onDone={(name) => {
    used(invite.code); setTab('plan'); say("You're in");
    if (!isInstalled() && (isApple || insideAnotherApp || installable)) getApp(withName(inviteLink(invite, location.origin + location.pathname), name));
  }} />;
  if (asked && !open) setOpen({ kind: 'join', link: location.href }); // this phone has trips of its own: ask what to do with them
  const close = () => { if (open?.kind === 'join' && invite) used(invite.code); setOpen(null); };
  /** Saves changes and offers Undo, which puts back only the fields that changed. */
  async function act(ops: Op[], text: string) {
    const back = ops.map((o) => { const was = plans.find((p) => p.id === o.id) as unknown as Record<string, unknown> | undefined; return { ...o, patch: Object.fromEntries(Object.keys(o.patch).map((k) => [k, was?.[k] ?? (k === 'deleted' ? !o.patch[k] : null)])) }; });
    const ok = await app.save(ops);
    if (ok) say(text, () => void app.save(back));
    return ok;
  }
  const tick = (p: Plan, done: boolean) => void app.save([change('plan', p.id, { done, doneBy: done ? me.id : '' })]);
  const nextFree = (d: number) => { const e = Math.max(0, ...plans.filter((p) => p.day === d).map((p) => p.start + p.dur)); return e === 0 ? 540 : Math.min(e, 1380); };
  const add = (d: number | null, start?: number) => setOpen({ kind: 'edit', id: newId(), isNew: true, data: blankPlan(trip!.id, { day: d, start: start ?? (d === null ? 600 : nextFree(d)) }) });
  const edit = (p: Plan, schedule = false) => { const { id, ...data } = p; const d = day ?? 0; setOpen({ kind: 'edit', id, isNew: false, data: schedule && p.day === null ? { ...data, day: d, start: nextFree(d) } : data }); };

  async function savePlan(id: string, data: PlanData, isNew: boolean): Promise<string | null> {
    const old = plans.find((p) => p.id === id) as (Plan & Record<string, unknown>) | undefined;
    const patch = isNew || !old ? data : Object.fromEntries(Object.entries(data).filter(([k, v]) => old[k] !== v));
    const ops: Op[] = [change('plan', id, patch)];
    if (data.day !== null && (isNew || ['day', 'start', 'dur'].some((k) => k in patch))) {
      const there = plans.filter((p) => p.day === data.day && p.id !== id), fit = arrange(there, { id, start: data.start, dur: data.dur }, true);
      if (!fit) return "The plans after it would run past midnight. Choose an earlier time or make it shorter.";
      for (const p of there) if (fit.get(p.id) !== p.start) ops.push(change('plan', p.id, { start: fit.get(p.id) }));
    }
    if (Object.keys(patch).length && !(await app.save(ops))) return "That didn't save. Try again.";
    setOpen(null);
    say(data.day === null ? 'Saved to Ideas' : `Saved to Day ${data.day + 1}`);
    if (data.day !== null && tab === 'plan' && day !== null) setDay(data.day);
    return null;
  }
  async function saveTrip(t: TripData, isNew: boolean) {
    const id = isNew ? newId() : trip!.id;
    const lost = isNew ? [] : plans.filter((p) => p.day !== null && p.day >= t.dayCount).map((p) => change('plan', p.id, { day: null }));
    const ok = await app.save([change('trip', id, t), ...lost]);
    if (ok) { if (isNew) app.openTrip(id); setOpen(null); setTab('plan'); say(isNew ? 'Trip created' : 'Trip saved'); }
    return ok;
  }

  async function importTrip(f: File): Promise<string | null> {
    try {
      const text = await f.text(), up = trip && readUpdate(text, trip, plans);
      if (up === 'other trip') return 'That update is for a different trip. Open that trip first, then try again.';
      if (up) {
        if (up.ops.length && !(await app.save(up.ops))) return "That didn't save. Try again.";
        setOpen(null); setTab('plan');
        say(up.ops.length ? `${up.name}: ${up.added} added, ${up.changed} changed` : 'Your trip already has this update', up.ops.length ? () => void app.save(up.undo) : undefined);
        return null;
      }
      const { tripId, items } = fromBundle(text);
      if (!(await app.save(items.map((i) => ({ id: i.id, kind: i.kind, patch: { ...i.data } }))))) return "That didn't save. Try again.";
      app.openTrip(tripId); setOpen(null); setTab('plan'); say('Trip added'); return null;
    } catch { return "That file isn't a trip from this app."; }
  }
  async function exportTrip() {
    const file = new File([toBundle(trip!, plans)], `${trip!.title.replace(/[\\/:*?"<>|]/g, ' ')}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }

  const tripSheet = open?.kind === 'trip' && <TripSheet key={trip?.id ?? 'none'} trip={trip} trips={app.trips} shared={!!app.family} losing={(n) => plans.filter((p) => p.day !== null && p.day >= n).length}
    onImport={importTrip} onExport={exportTrip} onClose={close} onSave={saveTrip} onOpen={(id) => { app.openTrip(id); setOpen(null); setTab('plan'); }}
    onDelete={async (id) => { if (await app.save([change('trip', id, { deleted: true })])) { setOpen(null); say('Trip deleted', () => void app.save([change('trip', id, { deleted: false })])); } }} />;
  const viewed = open?.kind === 'view' ? plans.find((p) => p.id === open.id) : undefined;
  const ideas = plans.filter((p) => p.day === null).sort((a, b) => (a.title || a.titleZh).localeCompare(b.title || b.titleZh));
  const finishJoin = (text: string) => { close(); setTab('family'); say(text); };

  return (
    <div className="app">
      {trip ? <Header trip={trip} plans={plans} day={day} over={over} showDays={tab === 'plan' || tab === 'map'} onDay={setDay} onTrip={() => setOpen({ kind: 'trip' })} /> : <header className="top"><div className="top-row"><h1>Trip Companion</h1></div></header>}
      {trip?.isSample && !app.family && tab !== 'family' && import.meta.env.MODE !== 'single' && <div className="hintbar join"><p>This is a sample. Did your family invite you?</p><button type="button" onClick={() => setOpen({ kind: 'join', link: readInvite(location.hash) ? location.href : '' })}>Join them</button></div>}
      {tab === 'plan' && trip && day !== null && hint && <div className="hintbar"><p>Hold a bubble, then drag it up or down. Pull its bottom edge to give it more or less time.</p><button type="button" onClick={() => { remember('tc-hint', 'done'); setHint(false); }}>Got it</button></div>}
      <main ref={scroller}>
        {!app.durable && <p className="notice">Changes won't be kept. This browser has blocked storage.</p>}
        {tab === 'plan' && (!trip ? <div className="blank-in"><h2>No trips yet</h2><p className="lede">Create one to start planning.</p><button type="button" className="btn primary" onClick={() => setOpen({ kind: 'trip' })}>New trip</button></div>
          : day === null ? <>{trip.isSample && <p className="notice">This is a sample trip. Change anything you like.</p>}<Overview trip={trip} plans={plans} talk={talk} onDay={setDay} onOpen={(p) => setOpen({ kind: 'view', id: p.id })} onTick={tick} /></>
          : <DayBoard key={trip.id} trip={trip} day={day} plans={plans} talk={talk} onOpen={(p) => setOpen({ kind: 'view', id: p.id })} onAddAt={(s) => add(day, s)} onTick={tick} onOver={setOver}
              onMove={(ops, text) => { remember('tc-hint', 'done'); setHint(false); void act(ops, text); }} onNoRoom={() => say("That doesn't fit before midnight")} />)}
        {tab === 'map' && trip && <MapTab trip={trip} plans={plans} day={day} onOpen={(p) => setOpen({ kind: 'view', id: p.id })} />}
        {tab === 'ideas' && <section className="plain"><h2>Ideas</h2><p className="lede">{ideas.length ? "Places you'd like to fit in somewhere." : 'Save restaurants, rainy-day places and maybes here.'}</p>
          <ul className="ideas">{ideas.map((p) => { const { tone, Icon, label } = CATEGORIES[p.category]; return <li key={p.id} className={`tone-${tone}`}>
            <button type="button" className="idea" onClick={() => setOpen({ kind: 'view', id: p.id })}><span className="dot"><Icon size={17} aria-label={label} /></span><span><strong>{p.title || p.titleZh}</strong>{p.title && p.titleZh && <span className="zh" lang="zh-CN">{p.titleZh}</span>}{p.notes && <span className="note">{p.notes}</span>}</span></button>
            <button type="button" className="btn" onClick={() => edit(p, true)}>Add to a day</button></li>; })}</ul></section>}
        {tab === 'family' && <FamilyTab onIcon={getApp} app={app} say={tell} onStart={() => setOpen({ kind: 'start' })} onJoin={() => setOpen({ kind: 'join', link: readInvite(location.hash) ? location.href : '' })} onOpen={(id) => setOpen({ kind: 'view', id })} />}
      </main>
      {trip && tab !== 'family' && tab !== 'map' && <button type="button" className="fab" onClick={() => add(tab === 'ideas' ? null : day ?? 0)} aria-label={tab === 'ideas' ? 'Add an idea' : 'Add a plan'}><Plus size={28} /></button>}
      <nav className="tabs" aria-label="Main">{TABS.map(([id, label, Icon]) => <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><span><Icon size={23} aria-hidden />{id === 'family' && app.trouble && <i aria-label="Not connected" />}</span>{label}</button>)}</nav>
      <div className="toasts" role="status">{toast ? <div className="toast"><span>{toast.text}</span>{toast.undo && <button type="button" onClick={() => { toast.undo!(); setToast(null); }}>Undo</button>}</div> : null}</div>

      {viewed && trip && <PlanView key={viewed.id} trip={trip} plan={viewed} comments={comments.filter((c) => c.planId === viewed.id)} people={app.people} me={me} say={tell} onClose={close} onEdit={() => edit(viewed, true)} onTick={(d) => tick(viewed, d)} onName={app.rename}
        onComment={(text, name) => app.save([change('comment', newId(), { tripId: trip.id, planId: viewed.id, text, name, at: Date.now() })])} onUncomment={(c) => void app.save([change('comment', c.id, { deleted: true })])} />}
      {open?.kind === 'edit' && trip && <PlanEdit key={open.id} trip={trip} plans={plans} plan={open.data} id={open.id} isNew={open.isNew} onClose={close} onSave={(d) => savePlan(open.id, d, open.isNew)}
        onDelete={async () => { setOpen(null); await act([change('plan', open.id, { deleted: true })], 'Deleted'); }} />}
      {tripSheet}
      {open?.kind === 'start' && <StartSheet app={app} say={tell} onClose={close} onDone={() => finishJoin('Sharing is on. Invite your family next.')} />}
      {open?.kind === 'join' && <JoinSheet app={app} link={open.link} onClose={close} onDone={() => finishJoin("You're in")} />}
    </div>
  );
}
