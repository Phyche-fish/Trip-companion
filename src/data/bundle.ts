import { MAX_DAYS, MIN_DUR, type Item, type Op, type Plan, type PlanData, type Trip } from '../domain/types';
import { CATEGORIES } from '../ui/categories';
import { blankPlan, blankTrip, newId } from '../domain/sample';

export const toBundle = (t: Trip, plans: Plan[]) => JSON.stringify({
  app: 'trip-companion', version: 1, trip: { title: t.title, startDate: t.startDate, dayCount: t.dayCount, tz: t.tz },
  plans: plans.map(({ id: _i, tripId: _t, by: _b, doneBy: _d, deleted: _x, ...p }) => p),
}, null, 1);

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v: unknown, lo: number, hi: number, or: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v as number))) : or);
function readPlan(p: Record<string, unknown>, tripId: string, dayCount: number): PlanData {
  const start = int(p.start, 0, 1440 - MIN_DUR, 600);
  return blankPlan(tripId, {
    day: p.day === null || p.day === undefined ? null : int(p.day, 0, dayCount - 1, 0), start, dur: int(p.dur, MIN_DUR, 1440 - start, MIN_DUR),
    category: (Object.hasOwn(CATEGORIES, p.category as string) ? p.category : 'sight') as PlanData['category'],
    title: str(p.title, 120), titleZh: str(p.titleZh, 120), place: str(p.place, 300), placeZh: str(p.placeZh, 300), notes: str(p.notes, 4000), done: p.done === true });
}

/**
 * An update file adds to a trip people are already using. It changes a plan only
 * if nobody has moved or ticked it, and never adds one that is already there,
 * so comments and edits survive and loading it twice does no harm.
 */
export function readUpdate(text: string, trip: Trip, plans: Plan[]): { name: string; ops: Op[]; undo: Op[]; added: number; changed: number } | 'other trip' | null {
  const b = JSON.parse(text);
  if (b?.app !== 'trip-companion' || !b.update || !Array.isArray(b.add) || !Array.isArray(b.change) || b.add.length + b.change.length > 500) return null;
  if (b.update.startDate !== trip.startDate) return 'other trip';
  const ops: Op[] = [], undo: Op[] = [];
  for (const c of b.change) {
    const p = plans.find((x) => x.titleZh === c.titleZh && x.start === c.start && x.day !== null && !x.done);
    if (!p) continue;
    const next = readPlan({ ...p, ...c.set }, trip.id, trip.dayCount) as unknown as Record<string, unknown>, was = p as unknown as Record<string, unknown>;
    const keys = Object.keys(next).filter((k) => next[k] !== was[k] && k in c.set);
    if (!keys.length) continue;
    ops.push({ id: p.id, kind: 'plan', patch: Object.fromEntries(keys.map((k) => [k, next[k]])) });
    undo.push({ id: p.id, kind: 'plan', patch: Object.fromEntries(keys.map((k) => [k, was[k]])) });
  }
  const changed = ops.length, now = plans.map((p) => ({ ...p, ...ops.find((o) => o.id === p.id)?.patch }) as Plan);
  for (const a of b.add) {
    const d = readPlan(a, trip.id, trip.dayCount);
    if (now.some((p) => (p.titleZh && p.titleZh === d.titleZh) || (p.day === d.day && p.start === d.start))) continue;
    const id = newId();
    ops.push({ id, kind: 'plan', patch: { ...d } }); undo.push({ id, kind: 'plan', patch: { deleted: true } });
  }
  return { name: str(b.update.name, 60), ops, undo, added: ops.length - changed, changed };
}

/** Reads a trip file into new items. Throws when it isn't one. Never trusts the contents. */
export function fromBundle(text: string): { tripId: string; items: Item[] } {
  const b = JSON.parse(text);
  if (b?.app !== 'trip-companion' || !Array.isArray(b.plans) || b.plans.length > 2000) throw new Error('not a trip file');
  const tripId = newId(), dayCount = int(b.trip?.dayCount, 1, MAX_DAYS, 1);
  let tz = str(b.trip?.tz, 60);
  try { new Intl.DateTimeFormat('en', { timeZone: tz || 'x' }); } catch { tz = 'Asia/Shanghai'; }
  const d = str(b.trip?.startDate, 10);
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : blankTrip().startDate;
  const plans = b.plans.map((p: Record<string, unknown>): Item => ({ id: newId(), kind: 'plan', data: readPlan(p, tripId, dayCount) }));
  return { tripId, items: [{ id: tripId, kind: 'trip', data: { title: str(b.trip?.title, 80) || 'Imported trip', startDate, dayCount, tz } }, ...plans] };
}
