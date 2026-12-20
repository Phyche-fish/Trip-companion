import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Comment, Family, Item, Kind, Kinds, Me, Op, Person, Plan, Trip } from '../domain/types';
import { newId, sampleItems } from '../domain/sample';
import { memoryStore, openStore, type Store } from '../data/store';
import { fromBundle } from '../data/bundle';
import { createFamily, exchange, newCode, SyncError, type Trouble } from '../data/family';

/** Set only when building a private preview, never in the public app. */
declare const __PREVIEW_TRIP__: string;
const POLL = 3000;
interface Boot { store: Store; items: Item[]; family: Family | null; me: Me; current?: string }
async function boot(): Promise<Boot> {
  let store: Store;
  try { store = await openStore(); } catch { store = memoryStore(); }
  let me = await store.get<Me>('me');
  if (!me) { me = { id: newId(), name: '' }; await store.reset(__PREVIEW_TRIP__ ? fromBundle(__PREVIEW_TRIP__).items : sampleItems(), { me }); }
  return { store, me, items: await store.items(), family: (await store.get<Family>('family')) ?? null, current: await store.get<string>('current') };
}
let booting: Promise<Boot> | undefined;

/** One change to one item. Only the changed fields are sent, so edits by two people merge. */
export const change = <K extends Kind>(kind: K, id: string, patch: Partial<Kinds[K]>): Op => ({ kind, id, patch: patch as Record<string, unknown> });

function describe(incoming: Item[], before: Map<string, Item>, me: string, nameOf: (id?: string) => string): string | null {
  const news = incoming.filter((i) => i.data.by && i.data.by !== me && JSON.stringify(i.data) !== JSON.stringify(before.get(i.id)?.data));
  const last = news[news.length - 1];
  if (!last) return null;
  const who = nameOf(last.data.by);
  const title = (id: string) => { const p = incoming.find((i) => i.id === id) ?? before.get(id); return p?.kind === 'plan' ? p.data.title || p.data.titleZh : 'a plan'; };
  const talk = news.find((i) => i.kind === 'comment' && !i.data.deleted);
  if (talk?.kind === 'comment') return `${talk.data.name} commented on ${title(talk.data.planId)}`;
  if (last.kind === 'person') return last.data.removed ? `${last.data.name} was removed` : before.has(last.id) && !before.get(last.id)!.data.deleted ? null : `${last.data.name} joined`;
  if (news.length > 1) return `${who} changed the plan`;
  if (last.kind === 'trip') return `${who} changed the trip details`;
  if (last.kind !== 'plan') return null;
  const old = before.get(last.id);
  const was = old?.kind === 'plan' ? old.data : undefined;
  const verb = last.data.deleted ? 'deleted' : !was ? 'added' : last.data.done !== was.done ? (last.data.done ? 'ticked off' : 'unticked') : 'changed';
  return `${who} ${verb} ${title(last.id)}`;
}

export function useApp(say: (text: string) => void) {
  const [b, setB] = useState<Boot | null>(null);
  const [fatal, setFatal] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [waiting, setWaiting] = useState(0);
  const ref = useRef<Boot | null>(null);
  const busy = useRef(false), again = useRef(false);
  const put = useCallback((next: Partial<Boot>) => { ref.current = { ...ref.current!, ...next }; setB(ref.current); }, []);

  useEffect(() => { (booting ??= boot()).then((x) => { ref.current = x; setB(x); }, () => setFatal(true)); }, []);

  const sync = useCallback(async (): Promise<boolean> => {
    const cur = ref.current;
    if (!cur?.family) return true;
    if (busy.current) { again.current = true; return true; }
    busy.current = true;
    const family = cur.family;
    let ok = true;
    try {
      const since = (await cur.store.get<number>('since')) ?? 0;
      const { keys, ops } = await cur.store.pending(200);
      const r = await exchange(family, since, ops);
      if (ref.current?.family?.code !== family.code) return true; // left the family meanwhile
      const before = new Map((await cur.store.items()).map((i) => [i.id, i]));
      if (keys.length || r.items.length || r.rev !== since) {
        await cur.store.settle(keys, r.items, r.rev);
        const items = await cur.store.items();
        if (items.some((i) => i.kind === 'person' && i.id === cur.me.id && i.data.removed)) { // the host removed this phone
          const fresh = sampleItems();
          await cur.store.reset(fresh, { family: null, since: 0 });
          setTrouble(null); setWaiting(0); put({ family: null, items: fresh });
          say('The host removed you from the family plan');
          return true;
        }
        put({ items });
        if (since > 0) {
          const names = new Map(items.flatMap((i) => (i.kind === 'person' ? [[i.id, i.data.name] as const] : [])));
          const text = describe(r.items, before, cur.me.id, (id) => names.get(id ?? '') ?? 'Someone');
          if (text) say(text);
        }
      }
      const left = (await cur.store.pending(500)).keys.length;
      setWaiting(left); if (left) again.current = true;
      setTrouble(null);
    } catch (e) { ok = false; setTrouble(e instanceof SyncError ? e.why : 'server'); }
    finally { busy.current = false; }
    if (again.current && ok) { again.current = false; void sync(); }
    return ok;
  }, [put, say]);

  const family = b?.family;
  useEffect(() => {
    if (!family) return;
    let timer = 0, fails = 0, live = true;
    const loop = async () => {
      clearTimeout(timer);
      if (document.visibilityState === 'visible') fails = (await sync()) ? 0 : fails + 1;
      if (live) { clearTimeout(timer); timer = window.setTimeout(loop, Math.min(POLL * 2 ** fails, 30_000)); }
    };
    const wake = () => { fails = 0; void loop(); };
    void loop();
    document.addEventListener('visibilitychange', wake); window.addEventListener('online', wake);
    return () => { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); };
  }, [family, sync]);

  /** Saves on the phone first, then tells the family. */
  const save = useCallback(async (ops: Op[]) => {
    const cur = ref.current;
    if (!cur) return false;
    const signed = ops.map((o) => ({ ...o, patch: { ...o.patch, by: cur.me.id } }));
    try {
      await cur.store.apply(signed, !!cur.family);
      put({ items: await cur.store.items() });
      if (cur.family) { setWaiting((n) => n + signed.length); void sync(); }
      navigator.storage?.persist?.().catch(() => {});
      return true;
    } catch { say("That didn't save. Check your phone has free space, then try again."); return false; }
  }, [put, sync, say]);

  const person = (me: Me): Item => ({ id: me.id, kind: 'person', data: { name: me.name, by: me.id, removed: false, deleted: false } });
  const rename = async (name: string) => {
    const cur = ref.current!, me = { ...cur.me, name: name.trim() };
    await cur.store.set('me', me); put({ me });
    await save([change('person', me.id, { name: me.name })]);
  };
  const startFamily = async (project: { url: string; key: string }, name: string, withSample: boolean) => {
    const cur = ref.current!, me = { ...cur.me, name: name.trim() }, f: Family = { ...project, code: newCode() };
    const skip = new Set(withSample ? [] : cur.items.filter((i) => i.kind === 'trip' && i.data.isSample).map((i) => i.id));
    const keep = cur.items.filter((i) => i.kind !== 'person' && !i.data.deleted && !(i.kind === 'trip' ? skip.has(i.id) : skip.has(i.data.tripId)));
    await createFamily(f);
    await cur.store.reset([], { me, family: f, since: 0 });
    await cur.store.apply([person(me), ...keep].map((i) => ({ id: i.id, kind: i.kind, patch: { ...i.data, ...(i.id === me.id && { host: true }) } })), true);
    put({ me, family: f, items: await cur.store.items() });
  };
  const join = async (f: Family, name: string, bringMine: boolean) => {
    const cur = ref.current!, r = await exchange(f, 0, []);
    // The same name means the same person, so using a second phone or adding an icon doesn't list them twice.
    const same = (s: string) => s.trim().toLocaleLowerCase();
    const known = r.items.find((i) => i.kind === 'person' && !i.data.deleted && same(i.data.name) === same(name));
    const me = { id: known?.id ?? cur.me.id, name: name.trim() };
    const sample = new Set(cur.items.filter((i) => i.kind === 'trip' && i.data.isSample).map((i) => i.id));
    const mine = bringMine ? cur.items.filter((i) => i.kind !== 'person' && !i.data.deleted && !(i.kind === 'trip' ? sample.has(i.id) : sample.has(i.data.tripId))) : [];
    await cur.store.reset(r.items, { me, family: f, since: r.rev });
    await cur.store.apply([person(me), ...mine].map((i) => ({ id: i.id, kind: i.kind, patch: { ...i.data } })), true);
    put({ me, family: f, items: await cur.store.items() });
  };
  const beHost = () => save([change('person', ref.current!.me.id, { host: true })]);
  /** Their phone drops the plan the next time the app is open. The invite link itself keeps working. */
  const removePerson = (id: string) => save([change('person', id, { removed: true, deleted: true, host: false })]);
  const leave = async () => {
    const cur = ref.current!;
    await cur.store.reset(cur.items, { family: null, since: 0 });
    setTrouble(null); setWaiting(0); put({ family: null });
  };
  const openTrip = (id: string) => { put({ current: id }); void ref.current?.store.set('current', id); };

  const view = useMemo(() => {
    const trips: Trip[] = [], plans: Plan[] = [], comments: Comment[] = [], people: Person[] = [];
    for (const i of b?.items ?? []) {
      if (i.data.deleted) continue;
      if (i.kind === 'trip') trips.push({ ...i.data, id: i.id });
      else if (i.kind === 'plan') plans.push({ ...i.data, id: i.id });
      else if (i.kind === 'comment') comments.push({ ...i.data, id: i.id });
      else people.push({ ...i.data, id: i.id });
    }
    trips.sort((x, y) => x.startDate.localeCompare(y.startDate));
    comments.sort((x, y) => x.at - y.at);
    const trip = trips.find((t) => t.id === b?.current) ?? trips[0] ?? null;
    return { trips, trip, people, plans: plans.filter((p) => p.tripId === trip?.id), comments: comments.filter((c) => c.tripId === trip?.id) };
  }, [b?.items, b?.current]);

  return { ready: !!b, fatal, ...view, me: b?.me ?? { id: '', name: '' }, family: family ?? null, durable: b?.store.durable ?? true, trouble, waiting, save, rename, startFamily, join, leave, openTrip, beHost, removePerson };
}
export type AppState = ReturnType<typeof useApp>;
