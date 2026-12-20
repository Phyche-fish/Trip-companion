import { useState, type FormEvent } from 'react';
import { Copy, Pencil, SendHorizontal, Trash2 } from 'lucide-react';
import { DAY_END, MIN_DUR, type Category, type Comment, type Me, type Person, type Plan, type PlanData, type Trip } from '../domain/types';
import { addDays, clock, dayLabel, formatDur, parseClock } from '../domain/time';
import { appleLink, baiduLink, mapQuery } from '../domain/maps';
import { CATEGORIES } from './categories';
import { Sheet } from './Sheet';

export const ago = (at: number) => {
  const m = Math.floor((Date.now() - at) / 60_000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short' }).format(at);
};
export const Face = ({ name }: { name: string }) => <span className={`face f${[...name].reduce((n, c) => n + c.codePointAt(0)!, 0) % 5}`} aria-hidden>{[...name.trim()][0]?.toUpperCase() ?? '?'}</span>;
const copy = async (text: string, say: (t: string) => void) => { try { await navigator.clipboard.writeText(text); say('Copied'); } catch { say("Couldn't copy. Press and hold the text instead."); } };

interface ViewProps {
  trip: Trip; plan: Plan; comments: Comment[]; people: Person[]; me: Me; say: (t: string) => void;
  onClose: () => void; onEdit: () => void; onTick: (d: boolean) => void; onName: (n: string) => Promise<void>; onComment: (text: string, name: string) => Promise<boolean>; onUncomment: (c: Comment) => void;
}
export function PlanView({ trip, plan: p, comments, people, me, say, onClose, onEdit, onTick, onName, onComment, onUncomment }: ViewProps) {
  const [text, setText] = useState(''), [name, setName] = useState('');
  const [error, setError] = useState('');
  const spot = mapQuery(p);
  const doneBy = people.find((x) => x.id === p.doneBy)?.name;
  async function send(e: FormEvent) {
    e.preventDefault();
    const who = me.name || name.trim();
    if (!text.trim()) return;
    if (!who) return setError('Add your name so your family knows who wrote it.');
    if (!me.name) await onName(who);
    if (await onComment(text.trim(), who)) { setText(''); setError(''); }
  }
  return (
    <Sheet title={p.title || p.titleZh} onClose={onClose} action={<button type="button" className="icon-btn" onClick={onEdit} aria-label="Edit"><Pencil size={20} /></button>}
      footer={<form onSubmit={send}>
        {!me.name && text && <label>Your name<input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} autoComplete="given-name" /></label>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="write"><input aria-label="Write a comment" placeholder="Write a comment" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} enterKeyHint="send" autoComplete="off" /><button type="submit" className="send" aria-label="Send comment" disabled={!text.trim()}><SendHorizontal size={21} /></button></div>
      </form>}>
      {p.title && p.titleZh && <p className="big-zh" lang="zh-CN">{p.titleZh}</p>}
      <p className="when-line">{p.day === null ? 'In Ideas, no day chosen yet' : <><b>{clock(p.start)} to {clock(p.start + p.dur)}</b> on Day {p.day + 1}, {dayLabel(addDays(trip.startDate, p.day), { weekday: 'short', day: 'numeric', month: 'short' })}</>}</p>
      {p.day === null ? <button type="button" className="btn primary" onClick={onEdit}>Choose a day</button>
        : <button type="button" className={p.done ? 'btn' : 'btn primary'} onClick={() => onTick(!p.done)}>{p.done ? `Done${doneBy ? `, ticked by ${doneBy}` : ''}. Undo?` : 'Mark as done'}</button>}
      {(p.place || p.placeZh) && <div className="place">{p.place && <p>{p.place}</p>}{p.placeZh && <p lang="zh-CN">{p.placeZh}</p>}<button type="button" className="icon-btn" aria-label="Copy address" onClick={() => copy(p.placeZh || p.place, say)}><Copy size={19} /></button></div>}
      {spot && <div className="maps"><a className="btn" href={baiduLink(spot)} target="_blank" rel="noreferrer" lang="zh-CN">百度地图</a><a className="btn" href={appleLink(spot)} target="_blank" rel="noreferrer">Apple Maps</a></div>}
      {p.notes && <p className="notes">{p.notes}</p>}
      <h3>Comments</h3>
      {comments.length === 0 && <p className="hint">No comments yet.</p>}
      <ul className="comments">{comments.map((c) => <li key={c.id}><Face name={c.name} /><div><b>{c.name}</b> <time>{ago(c.at)}</time><p>{c.text}</p></div>
        {c.by === me.id && <button type="button" className="icon-btn" aria-label="Delete comment" onClick={() => onUncomment(c)}><Trash2 size={18} /></button>}</li>)}</ul>
    </Sheet>
  );
}

const DURS = [...Array.from({ length: 15 }, (_, i) => MIN_DUR + i * 15), ...Array.from({ length: 16 }, (_, i) => 270 + i * 30)];
interface EditProps { trip: Trip; plans: Plan[]; plan: PlanData; id: string; isNew: boolean; onClose: () => void; onSave: (d: PlanData) => Promise<string | null>; onDelete: () => void }
export function PlanEdit({ trip, plans, plan, id, isNew, onClose, onSave, onDelete }: EditProps) {
  const [p, setP] = useState(plan), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const set = (x: Partial<PlanData>) => { setP((c) => ({ ...c, ...x })); setError(''); };
  const hit = p.day === null ? undefined : plans.find((o) => o.id !== id && o.day === p.day && o.start < p.start && o.start + o.dur > p.start);
  async function save() {
    if (!p.title.trim() && !p.titleZh.trim()) return setError('Add a name first.');
    if (p.day !== null && p.start + p.dur > DAY_END) return setError('That runs past midnight. Choose an earlier time or make it shorter.');
    setBusy(true);
    const problem = await onSave({ ...p, title: p.title.trim(), titleZh: p.titleZh.trim() });
    if (problem) { setError(problem); setBusy(false); }
  }
  return (
    <Sheet title={isNew ? (p.day === null ? 'Add an idea' : 'Add a plan') : 'Edit plan'} onClose={onClose} footer={<>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="foot-row">{!isNew && <button type="button" className="btn danger" onClick={onDelete}>Delete</button>}<button type="button" className="btn primary" onClick={save} disabled={busy}>Save</button></div></>}>
      <label>Name<input value={p.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} autoComplete="off" /></label>
      <fieldset className="cats"><legend>Type</legend>{(Object.keys(CATEGORIES) as Category[]).map((k) => { const { label, tone, Icon } = CATEGORIES[k]; return (
        <label key={k} className={`cat tone-${tone}`}><input type="radio" name="cat" checked={p.category === k} onChange={() => set({ category: k })} /><Icon size={18} aria-hidden /> {label}</label>); })}</fieldset>
      <label>Day<select value={p.day ?? ''} onChange={(e) => set({ day: e.target.value === '' ? null : Number(e.target.value) })}>
        {Array.from({ length: trip.dayCount }, (_, i) => <option key={i} value={i}>Day {i + 1}, {dayLabel(addDays(trip.startDate, i), { weekday: 'short', day: 'numeric', month: 'short' })}</option>)}
        <option value="">No day yet, keep in Ideas</option></select></label>
      {p.day !== null && <><div className="row">
        <label>Starts<input type="time" value={clock(p.start)} onChange={(e) => { const m = parseClock(e.target.value); if (m !== null) set({ start: m }); }} /></label>
        <label>Takes<select value={p.dur} onChange={(e) => set({ dur: Number(e.target.value) })}>{[...new Set([...DURS, p.dur])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{formatDur(d)}</option>)}</select></label></div>
        <p className="hint">Ends at {clock(p.start + p.dur)}.{hit && ` It starts before ${hit.title || hit.titleZh} ends.`}</p></>}
      <label>Name in Chinese<input lang="zh-CN" value={p.titleZh} maxLength={120} onChange={(e) => set({ titleZh: e.target.value })} autoComplete="off" /></label>
      <label>Address<input value={p.place} maxLength={300} onChange={(e) => set({ place: e.target.value })} autoComplete="off" /></label>
      <label>Address in Chinese<input lang="zh-CN" value={p.placeZh} maxLength={300} onChange={(e) => set({ placeZh: e.target.value })} autoComplete="off" /></label>
      <label>Notes<textarea rows={4} maxLength={4000} value={p.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
    </Sheet>
  );
}
