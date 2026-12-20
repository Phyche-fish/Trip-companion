import { useMemo, useState } from 'react';
import { MAX_DAYS, type Trip, type TripData } from '../domain/types';
import { blankTrip } from '../domain/sample';
import { dayLabel } from '../domain/time';
import { Sheet } from './Sheet';
interface Props { trip: Trip | null; trips: Trip[]; shared: boolean; losing: (n: number) => number; onClose: () => void; onSave: (t: TripData, isNew: boolean) => Promise<boolean>; onOpen: (id: string) => void; onDelete: (id: string) => void; onImport: (f: File) => Promise<string | null>; onExport: () => void }
export function TripSheet({ trip, trips, shared, losing, onClose, onSave, onOpen, onDelete, onImport, onExport }: Props) {
  const [isNew, setIsNew] = useState(!trip), [t, setT] = useState<TripData>(() => trip ?? blankTrip());
  const [days, setDays] = useState(String(t.dayCount)), [sure, setSure] = useState(false), [error, setError] = useState('');
  const zones = useMemo(() => [...new Set([...((Intl as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? []), 'Asia/Shanghai', 'Australia/Sydney', t.tz])].sort(), [t.tz]);
  const set = (p: Partial<TripData>) => { setT((x) => ({ ...x, ...p })); setError(''); };
  const n = Number(days), valid = Number.isInteger(n) && n >= 1 && n <= MAX_DAYS, lost = !isNew && valid ? losing(n) : 0;
  async function save() {
    if (!t.title.trim()) return setError('Give the trip a name.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.startDate)) return setError('Choose the date the trip starts.');
    if (!valid) return setError(`Enter between 1 and ${MAX_DAYS} days.`);
    await onSave({ title: t.title.trim(), startDate: t.startDate, dayCount: n, tz: t.tz }, isNew);
  }
  return (
    <Sheet title={isNew ? 'New trip' : 'Trip details'} onClose={onClose} footer={<>{error && <p className="error" role="alert">{error}</p>}<div className="foot-row"><button type="button" className="btn primary" onClick={save}>{isNew ? 'Create trip' : 'Save'}</button></div></>}>
      <label>Trip name<input value={t.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} autoComplete="off" /></label>
      <div className="row"><label className="grow">Starts<input type="date" value={t.startDate} onChange={(e) => set({ startDate: e.target.value })} /></label>
        <label>Days<input inputMode="numeric" value={days} onFocus={(e) => e.target.select()} onChange={(e) => { setDays(e.target.value.trim()); setError(''); }} /></label></div>
      {lost > 0 && <p className="hint warn">{lost === 1 ? '1 plan is' : `${lost} plans are`} on the days you're removing. Saving moves {lost === 1 ? 'it' : 'them'} to Ideas.</p>}
      <label>Time zone there<select value={t.tz} onChange={(e) => set({ tz: e.target.value })}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</select></label>
      {!isNew && <><h3>Your trips</h3>
        <ul className="trips">{trips.map((x) => <li key={x.id}><button type="button" aria-current={x.id === trip?.id || undefined} onClick={() => onOpen(x.id)}><strong>{x.title}</strong><span>{dayLabel(x.startDate, { day: 'numeric', month: 'short', year: 'numeric' })}, {x.dayCount} {x.dayCount === 1 ? 'day' : 'days'}</span></button></li>)}</ul>
        <button type="button" className="btn" onClick={() => { const b = blankTrip(); setT(b); setDays(String(b.dayCount)); setIsNew(true); setError(''); }}>New trip</button>
        <label className="btn file">Add a trip or update from a file<input type="file" accept=".json,application/json" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setError((await onImport(f)) ?? ''); }} /></label>
        <button type="button" className="btn" onClick={onExport}>Save a copy of this trip</button>
        {sure ? <div className="confirm"><p>Delete "{trip!.title}" and all its plans{shared ? ' for everyone in the family' : ''}?</p><div className="foot-row"><button type="button" className="btn" onClick={() => setSure(false)}>Keep it</button><button type="button" className="btn danger" onClick={() => onDelete(trip!.id)}>Delete trip</button></div></div>
          : <button type="button" className="btn danger" onClick={() => setSure(true)}>Delete this trip</button>}</>}
    </Sheet>
  );
}
