import { MAX_DAYS, MIN_DUR, type Item, type Plan, type PlanData, type Trip } from '../domain/types';
import { CATEGORIES } from '../ui/categories';
import { blankPlan, blankTrip, newId } from '../domain/sample';

export const toBundle = (t: Trip, plans: Plan[]) => JSON.stringify({
  app: 'trip-companion', version: 1, trip: { title: t.title, startDate: t.startDate, dayCount: t.dayCount, tz: t.tz },
  plans: plans.map(({ id: _i, tripId: _t, by: _b, doneBy: _d, deleted: _x, ...p }) => p),
}, null, 1);

/** Reads a trip file into new items. Throws when it isn't one. Never trusts the contents. */
export function fromBundle(text: string): { tripId: string; items: Item[] } {
  const b = JSON.parse(text);
  if (b?.app !== 'trip-companion' || !Array.isArray(b.plans) || b.plans.length > 2000) throw new Error('not a trip file');
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
  const int = (v: unknown, lo: number, hi: number, or: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v as number))) : or);
  const tripId = newId(), dayCount = int(b.trip?.dayCount, 1, MAX_DAYS, 1);
  let tz = str(b.trip?.tz, 60);
  try { new Intl.DateTimeFormat('en', { timeZone: tz || 'x' }); } catch { tz = 'Asia/Shanghai'; }
  const d = str(b.trip?.startDate, 10);
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : blankTrip().startDate;
  const plans = b.plans.map((p: Record<string, unknown>): Item => {
    const start = int(p.start, 0, 1440 - MIN_DUR, 600);
    return { id: newId(), kind: 'plan', data: blankPlan(tripId, {
      day: p.day === null || p.day === undefined ? null : int(p.day, 0, dayCount - 1, 0), start, dur: int(p.dur, MIN_DUR, 1440 - start, MIN_DUR),
      category: (Object.hasOwn(CATEGORIES, p.category as string) ? p.category : 'sight') as PlanData['category'],
      title: str(p.title, 120), titleZh: str(p.titleZh, 120), place: str(p.place, 300), placeZh: str(p.placeZh, 300), notes: str(p.notes, 4000), done: p.done === true }) };
  });
  return { tripId, items: [{ id: tripId, kind: 'trip', data: { title: str(b.trip?.title, 80) || 'Imported trip', startDate, dayCount, tz } }, ...plans] };
}
