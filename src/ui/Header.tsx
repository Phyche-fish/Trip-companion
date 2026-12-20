import { useEffect, useRef } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { Plan, Trip } from '../domain/types';
import { addDays, dayLabel, todayIndex } from '../domain/time';
import { useNow } from './useNow';

interface Props { trip: Trip; plans: Plan[]; day: number | null; over: number | null; showDays: boolean; onDay: (d: number | null) => void; onTrip: () => void }
export function Header({ trip, plans, day, over, showDays, onDay, onTrip }: Props) {
  const i = todayIndex(trip, useNow());
  const badge = i < -1 ? `In ${-i} days` : i === -1 ? 'Tomorrow' : i < trip.dayCount ? `Day ${i + 1} of ${trip.dayCount}` : 'Finished';
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const s = strip.current, el = s?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (s && el) s.scrollTo({ left: el.offsetLeft - s.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [day, showDays]);
  return (
    <header className="top">
      <div className="top-row"><h1>{trip.title}</h1><span className="badge">{badge}</span>
        <button type="button" className="icon-btn" onClick={onTrip} aria-label="Trip details"><SlidersHorizontal size={21} /></button></div>
      {showDays && <div className="days" role="group" aria-label="Choose a day" ref={strip}>
        <button type="button" aria-pressed={day === null} onClick={() => onDay(null)}>All</button>
        {Array.from({ length: trip.dayCount }, (_, d) => {
          const list = plans.filter((p) => p.day === d), done = list.length > 0 && list.every((p) => p.done);
          return <button type="button" key={d} data-day={d} className={over === d ? 'over' : undefined} aria-pressed={day === d} onClick={() => onDay(d)}>
            Day {d + 1}<small>{done ? 'Done' : dayLabel(addDays(trip.startDate, d), { day: 'numeric', month: 'short' })}</small></button>;
        })}
      </div>}
    </header>
  );
}
