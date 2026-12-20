import type { PlanData } from './types';
/** What to look up: a single named place by name, anything else by its address. */
export function mapQuery(p: Pick<PlanData, 'category' | 'title' | 'titleZh' | 'place' | 'placeZh'>) {
  const city = /^.{2,6}?市/.exec(p.placeZh)?.[0] ?? '';
  const named = (p.category === 'sight' || p.category === 'food') && p.titleZh && !/\s/.test(p.titleZh);
  const q = named ? `${city} ${p.titleZh}`.trim() : p.placeZh || p.place;
  return q ? { q, city } : null;
}
export const baiduLink = ({ q, city }: { q: string; city: string }) => `https://api.map.baidu.com/place/search?${new URLSearchParams({ query: q, region: city || '全国', output: 'html', src: 'webapp.family.tripcompanion' })}`.replace(/\+/g, '%20');
export const appleLink = ({ q }: { q: string }) => `https://maps.apple.com/?q=${encodeURIComponent(q)}`;
type Spot = { q: string; city: string };
export const baiduRoute = (from: Spot, to: Spot) => `https://api.map.baidu.com/direction?${new URLSearchParams({ origin: from.q.replace(/\s/g, ''), destination: to.q.replace(/\s/g, ''), mode: 'transit', region: from.city || to.city || '全国', ...(to.city && to.city !== from.city && { destination_region: to.city }), output: 'html', src: 'webapp.family.tripcompanion' })}`;
