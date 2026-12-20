import { ChevronRight, MessageCircle } from 'lucide-react';
import type { Plan, Trip } from '../domain/types';
import { addDays, clock, dayLabel } from '../domain/time';
import { CATEGORIES } from './categories';
import { Tick } from './Tick';
interface Props { trip: Trip; plans: Plan[]; talk: Map<string, number>; onDay: (d: number) => void; onOpen: (p: Plan) => void; onTick: (p: Plan, d: boolean) => void }
export function Overview({ trip, plans, talk, onDay, onOpen, onTick }: Props) {
  return <>{Array.from({ length: trip.dayCount }, (_, d) => {
    const list = plans.filter((p) => p.day === d).sort((a, b) => a.start - b.start);
    return <section key={d} className="day">
      <h2><button type="button" onClick={() => onDay(d)}>Day {d + 1} <span>{dayLabel(addDays(trip.startDate, d), { weekday: 'long', day: 'numeric', month: 'long' })}</span><ChevronRight size={20} aria-hidden /></button></h2>
      {list.length > 0 && <ul>{list.map((p) => {
        const { tone, Icon, label } = CATEGORIES[p.category], n = talk.get(p.id);
        return <li key={p.id} className={`tone-${tone}${p.done ? ' done' : ''}`}>
          <button type="button" className="line" onClick={() => onOpen(p)}><time>{clock(p.start)}</time><span className="dot"><Icon size={16} aria-label={label} /></span><span className="names"><strong>{p.title || p.titleZh}</strong>{p.title && p.titleZh && <span className="zh" lang="zh-CN">{p.titleZh}</span>}</span>{n && <span className="talk"><MessageCircle size={15} aria-label="Comments" />{n}</span>}</button>
          <Tick done={p.done} name={p.title || p.titleZh} onChange={(x) => onTick(p, x)} />
        </li>;
      })}</ul>}
      {!list.length && <p className="lede">Nothing planned yet</p>}
    </section>;
  })}</>;
}
