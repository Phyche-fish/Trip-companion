import { Fragment } from 'react';
import { Route } from 'lucide-react';
import type { Plan, Trip } from '../domain/types';
import { appleLink, baiduLink, baiduRoute, mapQuery } from '../domain/maps';
import { addDays, clock, dayLabel } from '../domain/time';
interface Props { trip: Trip; plans: Plan[]; day: number | null; onOpen: (p: Plan) => void }
/** Every stop in order, each with its map, and the way from one to the next. */
export function MapTab({ trip, plans, day, onOpen }: Props) {
  const days = day === null ? Array.from({ length: trip.dayCount }, (_, i) => i) : [day];
  return <section className="plain"><p className="lede">Tap a map to see the place or get directions. Maps open in Baidu or Apple Maps and need internet.</p>
    {days.map((d) => {
      const list = plans.filter((p) => p.day === d).sort((a, b) => a.start - b.start);
      if (day === null && !list.length) return null;
      let last: ReturnType<typeof mapQuery> = null;
      return <Fragment key={d}><h2>Day {d + 1} <small>{dayLabel(addDays(trip.startDate, d), { weekday: 'long', day: 'numeric', month: 'long' })}</small></h2>
        {!list.length && <p className="lede">Nothing planned yet.</p>}
        <ol className="stops">{list.map((p, i) => {
          const spot = mapQuery(p), from = last; if (spot) last = spot;
          return <li key={p.id}>
            {spot && from && from.q !== spot.q && <a className="route" href={baiduRoute(from, spot)} target="_blank" rel="noreferrer"><Route size={18} aria-hidden />Directions to the next stop</a>}
            <div className="stop"><button type="button" onClick={() => onOpen(p)}><b className="num">{i + 1}</b><span><strong>{p.title || p.titleZh}</strong>{p.title && p.titleZh && <span className="zh" lang="zh-CN">{p.titleZh}</span>}<time>{clock(p.start)}</time></span></button>
              {spot ? <div className="maps"><a className="btn" href={baiduLink(spot)} target="_blank" rel="noreferrer" lang="zh-CN">百度地图</a><a className="btn" href={appleLink(spot)} target="_blank" rel="noreferrer">Apple Maps</a></div>
                : <p className="hint">Add an address to see this on a map.</p>}</div></li>;
        })}</ol></Fragment>;
    })}</section>;
}
