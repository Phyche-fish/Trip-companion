import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { arrange } from '../src/domain/arrange';
import { openStore } from '../src/data/store';
import { checkProject, inviteLink, newCode, readInvite } from '../src/data/family';
import { fromBundle, toBundle } from '../src/data/bundle';
import { mapQuery } from '../src/domain/maps';
import { sampleItems } from '../src/domain/sample';
const s = (id: string, start: number, dur = 60) => ({ id, start, dur });
const fit = (...a: Parameters<typeof arrange>) => { const r = arrange(...a); return r && Object.fromEntries(r); };

describe('moving plans', () => {
  it('leaves others alone when there is room', () => expect(fit([s('a', 600), s('b', 720)], s('m', 840))).toEqual({ a: 600, b: 720, m: 840 }));
  it('pushes later plans only as far as needed', () => expect(fit([s('a', 600), s('b', 660), s('c', 900)], s('m', 585))).toEqual({ m: 585, a: 645, b: 705, c: 900 }));
  it('drops after a plan when past its middle', () => expect(fit([s('a', 600, 120)], s('m', 675))).toEqual({ a: 600, m: 720 }));
  it('lets a plan jump over the next one', () => expect(fit([s('m', 540), s('a', 600)], s('m', 645))).toEqual({ a: 600, m: 660 }));
  it('growing a plan pushes the next', () => expect(fit([s('a', 660)], s('m', 600, 105), true)).toEqual({ m: 600, a: 705 }));
  it('refuses to run past midnight', () => expect(arrange([s('a', 1380)], s('m', 1350))).toBeNull());
});
describe('phone storage', () => {
  it('keeps unsent changes on top of what the family sends', async () => {
    const st = await openStore('a');
    await st.apply([{ id: 'p', kind: 'plan', patch: { title: 'Old', done: false } }], false);
    await st.apply([{ id: 'p', kind: 'plan', patch: { done: true } }], true);
    const sent = await st.pending(10);
    await st.apply([{ id: 'p', kind: 'plan', patch: { start: 700 } }], true); // made while the first was being sent
    await st.settle(sent.keys, [{ id: 'p', kind: 'plan', data: { title: 'New', done: true, start: 600 } } as never], 5);
    expect((await (await openStore('a')).items())[0]!.data).toMatchObject({ title: 'New', done: true, start: 700 });
    expect((await st.pending(10)).ops).toHaveLength(1);
  });
});
describe('invites', () => {
  const f = { url: 'https://abcd1234.supabase.co', key: 'sb_publishable_x', code: newCode() };
  it('round-trips', () => expect(readInvite('Join us! ' + inviteLink(f, 'https://x.github.io/t/'))).toEqual(f));
  it('refuses other servers and secret keys', () => {
    expect(readInvite(inviteLink({ ...f, url: 'https://evil.example' }, 'https://x/'))).toBeNull();
    expect(checkProject(f.url, 'sb_secret_abc')).toMatch(/secret/);
  });
});
it('sample plans never overlap', () => {
  const p = sampleItems().flatMap((i) => (i.kind === 'plan' && i.data.day !== null ? [i.data] : [])).sort((a, b) => a.day! - b.day! || a.start - b.start);
  p.forEach((x, i) => { const n = p[i + 1]; if (n && n.day === x.day) expect(n.start).toBeGreaterThanOrEqual(x.start + x.dur); });
});

describe('trip files', () => {
  it('survive export and import', () => {
    const items = sampleItems(), t = items[0]!, plans = items.flatMap((i) => (i.kind === 'plan' ? [{ ...i.data, id: i.id }] : []));
    const back = fromBundle(toBundle({ ...(t.data as never as object), id: t.id } as never, plans)).items;
    expect(back.filter((i) => i.kind === 'plan').map((i) => ({ ...i.data, tripId: '' }))).toEqual(plans.map(({ id: _, ...p }) => ({ ...p, tripId: '' })));
  });
  it('bad values are tamed and other files refused', () => {
    expect(() => fromBundle('{"a":1}')).toThrow();
    expect(fromBundle('{"app":"trip-companion","trip":{"dayCount":2},"plans":[{"day":9,"start":-5,"category":"constructor"}]}').items[1]!.data).toMatchObject({ day: 1, start: 0, category: 'sight' });
  });
});
it('looks up places by city and name, and journeys by address', () => {
  const p = { title: '', place: '', titleZh: '绿波廊', placeZh: '上海市黄浦区豫园路115号', category: 'food' as const };
  expect(mapQuery(p)!.q).toBe('上海市 绿波廊');
  expect(mapQuery({ ...p, titleZh: '上海虹桥 到 杭州东', placeZh: '上海市闵行区上海虹桥站', category: 'transit' })!.q).toBe('上海市闵行区上海虹桥站');
});
