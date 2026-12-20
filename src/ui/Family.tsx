import { useState } from 'react';
import setup from '../../supabase/setup.sql?raw';
import type { Comment, Family, Plan } from '../domain/types';
import { checkProject, EXPLAIN, inviteLink, readInvite, SyncError, withName } from '../data/family';
import type { AppState } from '../state/useApp';
import { ago, Face } from './PlanSheet';
import { insideAnotherApp, isApple, isInstalled, Qr, useInstallOffer } from './Invite';
import { Sheet } from './Sheet';

const PREVIEW = import.meta.env.MODE === 'single';
const base = () => location.origin + location.pathname;
const why = (e: unknown) => EXPLAIN[e instanceof SyncError ? e.why : 'server'];
async function toClipboard(text: string) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }

export function FamilyTab({ app, say, onStart, onJoin, onOpen, onIcon }: { onIcon: (link: string) => void; app: AppState; say: (t: string) => void; onStart: () => void; onJoin: () => void; onOpen: (id: string) => void }) {
  const { family, people, me, trouble, waiting, comments, plans } = app;
  const [name, setName] = useState(me.name), [sure, setSure] = useState(false), [out, setOut] = useState(''), [link, setLink] = useState(''), [qr, setQr] = useState(false), installable = useInstallOffer();
  async function invite(f: Family) {
    const url = inviteLink(f, base());
    if (navigator.share) { try { await navigator.share({ title: 'Our trip plan', text: 'Join our trip plan. Open this link and type your name. 加入我们的旅行计划，打开链接，输入名字就行。', url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    if (await toClipboard(url)) say('Invite link copied'); else setLink(url);
  }
  const host = people.some((p) => p.host), iAmHost = people.some((p) => p.id === me.id && p.host);
  const titleOf = (c: Comment) => { const p = plans.find((x: Plan) => x.id === c.planId); return p ? p.title || p.titleZh : null; };
  const recent = [...comments].reverse().filter(titleOf).slice(0, 30);
  return (
    <section className="plain">
      <h2>Family</h2>
      {!family ? <>
        <p className="lede">Plan together. When someone changes a plan, ticks it off or writes a comment, everyone sees it within a few seconds.</p>
        {PREVIEW ? <p className="notice-box">This is a preview, so sharing is off. It works once the app is online at its own address.</p>
          : <div className="stack"><button type="button" className="btn primary" onClick={onJoin}>Join with a family link</button><button type="button" className="btn" onClick={onStart}>Set up sharing for my family</button></div>}
      </> : <>
        <p className="lede" role="status">{trouble ? EXPLAIN[trouble] : waiting ? `Sending ${waiting} ${waiting === 1 ? 'change' : 'changes'}` : 'Up to date. Everyone sees changes within a few seconds.'}</p>
        <ul className="people">{people.map((p) => <li key={p.id}><Face name={p.name} /><span>{p.name}{p.id === me.id && ' (you)'}{p.host && <small>Host</small>}</span>
          {iAmHost && p.id !== me.id && out !== p.id && <button type="button" className="btn danger" aria-label={`Remove ${p.name}`} onClick={() => setOut(p.id)}>Remove</button>}
          {out === p.id && <div className="confirm"><p>Remove {p.name}? The plan disappears from their phone. Their comments stay, and they can come back with the family link.</p><div className="foot-row"><button type="button" className="btn" onClick={() => setOut('')}>Keep</button><button type="button" className="btn danger" onClick={async () => { if (await app.removePerson(p.id)) { setOut(''); say(`${p.name} was removed`); } }}>Remove</button></div></div>}</li>)}</ul>
        {!host && people.some((p) => p.id === me.id) && <div className="stack"><button type="button" className="btn" onClick={async () => { if (await app.beHost()) say("You're the host"); }}>Make me the host</button><p className="hint">The host can remove people. Only the person organising the trip should tap this.</p></div>}
        <div className="stack"><button type="button" className="btn primary" onClick={() => invite(family)}>Invite someone</button>
          <button type="button" className="btn" aria-expanded={qr} onClick={() => setQr(!qr)}>{qr ? 'Hide the QR code' : 'Show a QR code'}</button>
          {qr && <><Qr text={inviteLink(family, base())} /><p className="hint">With someone now? They point their phone's Camera at this then type their name.</p></>}
          {link && <label>Copy this link<textarea readOnly rows={4} value={link} onFocus={(e) => e.target.select()} /></label>}
          <p className="hint">Anyone with the link can see and change the plan, so only send it to family.</p></div>
      </>}
      <h2>Latest comments</h2>
      {recent.length === 0 ? <p className="lede">Open a plan to write the first one.</p>
        : <ul className="comments feed">{recent.map((c) => <li key={c.id}><button type="button" onClick={() => onOpen(c.planId)}><Face name={c.name} /><div><b>{c.name}</b> <time>{ago(c.at)}</time><p>{c.text}</p><small>{titleOf(c)}</small></div></button></li>)}</ul>}
      {family && <><h2>On this phone</h2>
        {!isInstalled() && (isApple || insideAnotherApp || installable) && <div className="stack"><button type="button" className="btn" onClick={() => onIcon(withName(inviteLink(family, base()), me.name))}>Get the app on this phone</button><p className="hint">Adds a Trip icon to your Home Screen that opens full screen.</p></div>}
        <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (name.trim()) { await app.rename(name); say('Name saved'); } }}>
          <div className="row end"><label className="grow">Your name<input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></label><button type="submit" className="btn" disabled={!name.trim() || name.trim() === me.name}>Save</button></div></form>
        {sure ? <div className="confirm"><p>This phone keeps a copy of the plan but stops sending and receiving changes.{waiting > 0 && ' Some of your changes have not been sent yet.'}</p><div className="foot-row"><button type="button" className="btn" onClick={() => setSure(false)}>Keep sharing</button><button type="button" className="btn danger" onClick={async () => { await app.leave(); setSure(false); say('This phone stopped sharing'); }}>Stop sharing</button></div></div>
          : <button type="button" className="btn danger wide" onClick={() => setSure(true)}>Stop sharing on this phone</button>}</>}
    </section>
  );
}

const Name = ({ value, set }: { value: string; set: (s: string) => void }) => <label>Your name<input value={value} maxLength={30} onChange={(e) => set(e.target.value)} autoComplete="given-name" /></label>;

export function JoinSheet({ app, link, onClose, onDone }: { app: AppState; link: string; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState(link), [name, setName] = useState(app.me.name), [bring, setBring] = useState(false), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const own = app.trips.filter((t) => !t.isSample).length;
  async function join() {
    const f = readInvite(text);
    if (!f) return setError("That isn't a complete family link. Copy the whole link and paste it again.");
    if (!name.trim()) return setError('Add your name so your family knows who you are.');
    setBusy(true);
    try { await app.join(f, name, bring); onDone(); } catch (e) { setError(why(e)); setBusy(false); }
  }
  return (
    <Sheet title="Join your family" onClose={onClose} footer={<>{error && <p className="error" role="alert">{error}</p>}<div className="foot-row"><button type="button" className="btn primary" onClick={join} disabled={busy}>{busy ? 'Joining' : 'Join'}</button></div></>}>
      <label>Family link<textarea rows={3} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} autoComplete="off" autoCapitalize="off" spellCheck={false} /></label>
      {!text && !!navigator.clipboard?.readText && <button type="button" className="btn" onClick={async () => { try { setText(await navigator.clipboard.readText()); } catch { setError('Press and hold the box, then tap Paste.'); } }}>Paste the link I copied</button>}
      <Name value={name} set={(s) => { setName(s); setError(''); }} />
      {own > 0 && <label className="switch"><span>Bring my trips<small>{bring ? 'Your family will see them too' : `${own === 1 ? 'The trip' : `The ${own} trips`} on this phone will be removed`}</small></span><input type="checkbox" role="switch" checked={bring} onChange={(e) => setBring(e.target.checked)} /></label>}
    </Sheet>
  );
}

export function StartSheet({ app, say, onClose, onDone }: { app: AppState; say: (t: string) => void; onClose: () => void; onDone: () => void }) {
  const [url, setUrl] = useState(''), [key, setKey] = useState(''), [name, setName] = useState(app.me.name), [sample, setSample] = useState(!app.trips.some((t) => !t.isSample));
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [script, setScript] = useState(false);
  const clear = (f: (s: string) => void) => (e: { target: { value: string } }) => { f(e.target.value); setError(''); };
  async function go() {
    const p = checkProject(url, key);
    if (typeof p === 'string') return setError(p);
    if (!name.trim()) return setError('Add your name so your family knows who you are.');
    setBusy(true);
    try { await app.startFamily(p, name, sample); onDone(); } catch (e) { setError(e instanceof SyncError && e.why === 'offline' ? "Couldn't reach that Supabase project. Check the address and your connection." : why(e)); setBusy(false); }
  }
  return (
    <Sheet title="Set up sharing" onClose={onClose} footer={<>{error && <p className="error" role="alert">{error}</p>}<div className="foot-row"><button type="button" className="btn primary" onClick={go} disabled={busy}>{busy ? 'Setting up' : 'Start sharing'}</button></div></>}>
      <p className="hint">Only one person does this, once. Everyone else just opens the link you send them.</p>
      <div className="step"><h3>1. Run the script</h3><p className="hint">In your Supabase project, open SQL Editor, paste this script and press Run. A project you already use is fine.</p>
        <button type="button" className="btn" onClick={async () => { if (await toClipboard(setup)) say('Script copied'); else setScript(true); }}>Copy the script</button>
        {script && <textarea aria-label="Setup script" readOnly rows={6} value={setup} onFocus={(e) => e.target.select()} />}</div>
      <div className="step"><h3>2. Paste the project details</h3>
        <label>Project URL<input inputMode="url" value={url} onChange={clear(setUrl)} autoComplete="off" autoCapitalize="off" spellCheck={false} /></label>
        <label>Publishable key<input value={key} onChange={clear(setKey)} autoComplete="off" autoCapitalize="off" spellCheck={false} /></label></div>
      <div className="step"><h3>3. Say who you are</h3><Name value={name} set={(s) => { setName(s); setError(''); }} /></div>
      {app.trips.some((t) => t.isSample) && <label className="switch"><span>Include the sample trip<small>Useful for trying it out together</small></span><input type="checkbox" role="switch" checked={sample} onChange={(e) => setSample(e.target.checked)} /></label>}
    </Sheet>
  );
}
