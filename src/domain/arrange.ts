import { DAY_END } from './types';
export interface Slot { id: string; start: number; dur: number }

/**
 * Fits `moved` into a day. Dropped on the top half of another plan it goes
 * before it, on the bottom half after it. Plans it now overlaps slide down,
 * and so do the ones after them, but only as far as needed. Gaps absorb the shift.
 * Returns new start times, or null when the day would run past midnight.
 */
export function arrange(others: Slot[], moved: Slot, keepStart = false): Map<string, number> | null {
  const list = others.filter((o) => o.id !== moved.id).sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  let at = list.findIndex((o) => (keepStart ? o.start >= moved.start : o.start + o.dur / 2 > moved.start));
  if (at < 0) at = list.length;
  const out = new Map(list.map((o) => [o.id, o.start]));
  const before = keepStart ? 0 : Math.max(0, ...list.slice(0, at).map((o) => o.start + o.dur));
  let end = Math.max(moved.start, before);
  out.set(moved.id, end);
  end += moved.dur;
  if (end > DAY_END) return null;
  for (const o of list.slice(at)) {
    if (o.start >= end) break;
    out.set(o.id, end);
    end += o.dur;
    if (end > DAY_END) return null;
  }
  return out;
}
