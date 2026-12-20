import type { Trip } from './types';
const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
const utc = (iso: string) => Date.parse(iso + 'T00:00:00Z');
export const addDays = (iso: string, n: number) => new Date(utc(iso) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY);
export const clock = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
export const parseClock = (s: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(s); return m ? +m[1]! * 60 + +m[2]! : null; };
export function nowIn(tz: string, at = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour! * 60 + +p.minute! };
}
/** Day number today (0 is day 1). Negative before the trip. */
export const todayIndex = (t: Trip, at = Date.now()) => daysBetween(t.startDate, nowIn(t.tz, at).date);
export const formatDur = (m: number) => [m >= 60 ? `${Math.floor(m / 60)} h` : '', m % 60 ? `${m % 60} min` : ''].filter(Boolean).join(' ');
export const dayLabel = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-AU', { ...o, timeZone: 'UTC' }).format(utc(iso));
