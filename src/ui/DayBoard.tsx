import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { GripVertical, MessageCircle } from 'lucide-react';
import { DAY_END, MIN_DUR, SNAP, type Op, type Plan, type Trip } from '../domain/types';
import { arrange } from '../domain/arrange';
import { clock, formatDur, nowIn, todayIndex } from '../domain/time';
import { change } from '../state/useApp';
import { CATEGORIES } from './categories';
import { Tick } from './Tick';
import { useNow } from './useNow';

const PX = 2; // screen pixels per minute: half an hour still fits a name, its Chinese name and the time
const HOLD = 230; // ms a finger rests on a bubble before it lifts; less than that is a scroll
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const snap = (v: number) => Math.round(v / SNAP) * SNAP;

interface Drag { id: string; size: boolean; top: number; start: number; dur: number; slots: Map<string, number>; over: number | null }
interface Press { plan: Plan; mode: 'grip' | 'body' | 'size'; id: number; x: number; y: number; lastX: number; lastY: number; scroll: number; live: boolean; timer: number }
interface Props {
  trip: Trip; day: number; plans: Plan[]; talk: Map<string, number>;
  onOpen: (p: Plan) => void; onAddAt: (start: number) => void; onTick: (p: Plan, done: boolean) => void;
  onMove: (ops: Op[], text: string) => void; onOver: (d: number | null) => void; onNoRoom: () => void;
}

export function DayBoard({ trip, day, plans, talk, onOpen, onAddAt, onTick, onMove, onOver, onNoRoom }: Props) {
  const list = useMemo(() => plans.filter((p) => p.day === day).sort((a, b) => a.start - b.start || a.id.localeCompare(b.id)), [plans, day]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const live = useRef<Drag | null>(null), press = useRef<Press | null>(null), quiet = useRef(0);
  const board = useRef<HTMLDivElement>(null);
  const first = Math.min(360, ...list.map((p) => Math.floor(p.start / 60) * 60));
  const now = useNow(), today = todayIndex(trip, now) === day, nowMin = nowIn(trip.tz, now).min;
  const env = useRef({ list, plans, first, day, onMove, onOver, onNoRoom });
  env.current = { list, plans, first, day, onMove, onOver, onNoRoom };
  const name = (p: Plan) => p.title || p.titleZh;

  useLayoutEffect(() => { // open the day at now, or at its first plan
    const at = today ? nowMin - 60 : (list[0]?.start ?? 540) - 30;
    board.current?.closest('main')?.scrollTo(0, Math.max(0, (at - first) * PX));
  }, [day, trip.id]);

  useEffect(() => {
    const el = board.current!, main = el.closest('main')!;
    const show = (d: Drag | null) => { live.current = d; setDrag(d); env.current.onOver(d?.over ?? null); };
    let frame = 0;

    const update = () => {
      const p = press.current;
      if (!p?.live) return;
      const { list, first, day } = env.current;
      const moved = (p.lastY - p.y + main.scrollTop - p.scroll) / PX;
      let { start, dur } = p.plan;
      if (p.mode === 'size') dur = clamp(snap(start + dur + moved) - start, MIN_DUR, DAY_END - start);
      const free = clamp(start + moved, first, DAY_END - dur);
      if (p.mode !== 'size') start = Math.abs(p.lastY - p.y) < 3 && main.scrollTop === p.scroll ? start : clamp(snap(free), first, DAY_END - dur);
      const at = p.mode === 'size' ? null : document.elementsFromPoint(p.lastX, p.lastY).map((x) => x.closest<HTMLElement>('[data-day]')).find(Boolean);
      const over = at && Number(at.dataset.day) !== day ? Number(at.dataset.day) : null;
      const prev = live.current;
      const fit = over === null ? arrange(list, { id: p.plan.id, start, dur }, p.mode === 'size') : new Map(list.map((x) => [x.id, x.start]));
      if (!fit && prev) return show({ ...prev, top: p.mode === 'size' ? prev.top : free, over }); // no room: stay at the last place that worked
      show({ id: p.plan.id, size: p.mode === 'size', top: p.mode === 'size' ? p.plan.start : free, start, dur, slots: fit ?? new Map(list.map((x) => [x.id, x.start])), over });
    };
    const glide = () => { // scroll along when held near the top or bottom edge
      const p = press.current;
      if (!p?.live) return;
      const r = main.getBoundingClientRect(), up = r.top + 56 - p.lastY, down = p.lastY - (r.bottom - 72);
      if (up > 0 && p.lastY > r.top) main.scrollTop -= Math.min(12, up / 4);
      else if (down > 0) main.scrollTop += Math.min(12, down / 4);
      update(); frame = requestAnimationFrame(glide);
    };
    const lift = () => { const p = press.current; if (p && !p.live) { p.live = true; navigator.vibrate?.(12); update(); frame = requestAnimationFrame(glide); } };
    const end = (save: boolean) => {
      const p = press.current, d = live.current;
      press.current = null; cancelAnimationFrame(frame);
      if (!p) return;
      clearTimeout(p.timer);
      if (!p.live) return;
      quiet.current = Date.now(); show(null);
      if (!save || !d) return;
      const { list, plans, onMove, onNoRoom } = env.current;
      if (d.over !== null) {
        const there = plans.filter((x) => x.day === d.over), fit = arrange(there, { id: d.id, start: p.plan.start, dur: p.plan.dur });
        if (!fit) return onNoRoom();
        const ops = there.filter((x) => fit.get(x.id) !== x.start).map((x) => change('plan', x.id, { start: fit.get(x.id) }));
        return onMove([change('plan', d.id, { day: d.over, start: fit.get(d.id) }), ...ops], `Moved to Day ${d.over + 1}`);
      }
      const ops = list.flatMap((x) => {
        const start = d.slots.get(x.id) ?? x.start, dur = x.id === d.id ? d.dur : x.dur;
        return start !== x.start || dur !== x.dur ? [change('plan', x.id, { ...(start !== x.start && { start }), ...(dur !== x.dur && { dur }) })] : [];
      });
      if (ops.length) onMove(ops, d.size ? `Now ${formatDur(d.dur)}` : `Moved to ${clock(d.slots.get(d.id)!)}`);
    };
    const move = (e: PointerEvent) => {
      const p = press.current;
      if (!p || e.pointerId !== p.id) return;
      p.lastX = e.clientX; p.lastY = e.clientY;
      if (p.live) return update();
      const far = Math.hypot(e.clientX - p.x, e.clientY - p.y);
      if (p.mode === 'body' && e.pointerType !== 'mouse') { if (far > 9) end(false); } else if (far > 4) lift();
    };
    const up = (e: PointerEvent) => { if (e.pointerId === press.current?.id) end(true); };
    const cancel = (e: PointerEvent) => { if (e.pointerId === press.current?.id) end(false); };
    const hold = (e: TouchEvent) => { if (press.current?.live && e.cancelable) e.preventDefault(); }; // stops the page scrolling under a lifted bubble
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') end(false); };
    const down = () => { const p = press.current; if (p) p.timer = window.setTimeout(lift, HOLD); };
    el.addEventListener('tc-press', down);
    el.addEventListener('touchmove', hold, { passive: false });
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel); window.addEventListener('keydown', esc);
    return () => {
      if (press.current) clearTimeout(press.current.timer);
      press.current = null; cancelAnimationFrame(frame); env.current.onOver(null);
      el.removeEventListener('tc-press', down); el.removeEventListener('touchmove', hold);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); window.removeEventListener('keydown', esc);
    };
  }, []);

  const start = (e: RPointerEvent, plan: Plan, mode: Press['mode']) => {
    if (e.button !== 0 || press.current) return;
    press.current = { plan, mode, id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, scroll: board.current!.closest('main')!.scrollTop, live: false, timer: 0 };
    if (mode === 'body' && e.pointerType !== 'mouse') board.current!.dispatchEvent(new Event('tc-press'));
  };
  const keys = (e: KeyboardEvent, p: Plan, size: boolean) => {
    const step = e.key === 'ArrowUp' ? -SNAP : e.key === 'ArrowDown' ? SNAP : 0;
    if (!step) return;
    e.preventDefault();
    const next = size ? { id: p.id, start: p.start, dur: Math.max(MIN_DUR, p.dur + step) } : { id: p.id, start: clamp(p.start + step, 0, DAY_END - p.dur), dur: p.dur };
    const fit = arrange(list, next, size);
    if (!fit) return onNoRoom();
    const ops = list.filter((x) => fit.get(x.id) !== x.start).map((x) => change('plan', x.id, { start: fit.get(x.id) }));
    if (next.dur !== p.dur) ops.push(change('plan', p.id, { dur: next.dur }));
    if (ops.length) onMove(ops, size ? `Now ${formatDur(next.dur)}` : `Moved to ${clock(fit.get(p.id)!)}`);
  };

  let reach = -1;
  return (
    <div className="board" ref={board} style={{ height: (DAY_END - first) * PX + 24 }} onContextMenu={(e) => e.preventDefault()}
      onClickCapture={(e) => { if (Date.now() - quiet.current < 350) { e.stopPropagation(); e.preventDefault(); } }}
      onClick={(e) => { if ((e.target as Element).closest('.bubble')) return; const y = e.clientY - board.current!.getBoundingClientRect().top; onAddAt(clamp(Math.floor((y / PX + first) / 30) * 30, 0, DAY_END - 60)); }}>
      {Array.from({ length: (DAY_END - first) / 60 }, (_, i) => <div key={i} className="hour" style={{ top: i * 60 * PX }}><span>{clock(first + i * 60)}</span></div>)}
      {!list.length && <p className="board-empty">Nothing planned yet. Tap a time to add something.</p>}
      {today && nowMin >= first && <div className="now" style={{ top: (nowMin - first) * PX }} aria-hidden />}
      {drag && !drag.size && drag.over === null && <div className="landing" style={{ top: (drag.slots.get(drag.id)! - first) * PX, height: drag.dur * PX - 4 }} />}
      {list.map((p) => {
        const mine = drag?.id === p.id;
        const dur = mine ? drag.dur : p.dur, at = drag?.slots.get(p.id) ?? p.start;
        const top = mine && !drag.size ? drag.top : at, h = dur * PX - 4;
        const { tone, Icon, label } = CATEGORIES[p.category], n = talk.get(p.id) ?? 0;
        const clash = !drag && p.start < reach; reach = Math.max(reach, p.start + p.dur);
        const fits = h < 80 ? ' slim' : '';
        return (
          <article key={p.id} className={`bubble tone-${tone}${fits}${p.done ? ' done' : ''}${mine ? ' lifted' : ''}${clash ? ' clash' : ''}${mine && drag.over !== null ? ' leaving' : ''}`} style={{ top: (top - first) * PX, height: h }}>
            <button type="button" className="grip" aria-label={`Move ${name(p)}. Use the up and down arrow keys.`} onPointerDown={(e) => start(e, p, 'grip')} onKeyDown={(e) => keys(e, p, false)}><span><Icon size={18} aria-label={label} /></span>{h >= 84 && <GripVertical size={16} aria-hidden />}</button>
            <button type="button" className="body" onPointerDown={(e) => start(e, p, 'body')} onClick={() => onOpen(p)}>
              <strong lang={p.title ? undefined : 'zh-CN'}>{name(p)}</strong>
              {p.title && p.titleZh && <span className="zh" lang="zh-CN">{p.titleZh}</span>}
              <span className="time">{clock(at)} to {clock(at + dur)}{n > 0 && <span className="talk"><MessageCircle size={15} aria-label="Comments" />{n}</span>}</span>
            </button>
            <Tick done={p.done} name={name(p)} onChange={(d) => onTick(p, d)} />
            <button type="button" className="pull" aria-label={`Change how long ${name(p)} takes. Use the up and down arrow keys.`} onPointerDown={(e) => start(e, p, 'size')} onKeyDown={(e) => keys(e, p, true)}><i /></button>
          </article>
        );
      })}
    </div>
  );
}
