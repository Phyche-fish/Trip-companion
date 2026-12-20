import type { CommentData, Item, PlanData, TripData } from './types';
import { addDays, nowIn } from './time';
export const newId = () => crypto.randomUUID();
export const blankPlan = (tripId: string, p: Partial<PlanData> = {}): PlanData => ({ tripId, day: 0, start: 600, dur: 60, category: 'sight', title: '', titleZh: '', place: '', placeZh: '', notes: '', done: false, ...p });
export const blankTrip = (p: Partial<TripData> = {}): TripData => ({ title: '', startDate: addDays(nowIn('Australia/Sydney').date, 14), dayCount: 5, tz: 'Asia/Shanghai', ...p });

export function sampleItems(): Item[] {
  let start = addDays(nowIn('Australia/Sydney').date, 21);
  while (new Date(start + 'T00:00:00Z').getUTCDay() !== 6) start = addDays(start, 1);
  const tripId = newId();
  const out: Item[] = [{ id: tripId, kind: 'trip', data: blankTrip({ title: 'Shanghai and Beijing', startDate: start, isSample: true }) }];
  const plan = (day: number | null, start: number, dur: number, category: PlanData['category'], title: string, titleZh = '', p: Partial<PlanData> = {}, ...talk: [string, string][]) => {
    const planId = newId();
    out.push({ id: planId, kind: 'plan', data: blankPlan(tripId, { day, start, dur, category, title, titleZh, ...p }) });
    talk.forEach(([name, text], i) => out.push({ id: newId(), kind: 'comment', data: { tripId, planId, name, text, at: Date.now() - (talk.length - i) * 3_600_000, by: `sample-${name}` } satisfies CommentData }));
  };
  plan(0, 1110, 60, 'flight', 'Land in Shanghai', '上海浦东国际机场');
  plan(0, 1230, 30, 'hotel', 'Check in', '酒店办理入住');
  plan(1, 540, 120, 'sight', 'Yu Garden', '豫园', { place: 'Huangpu District, Shanghai', placeZh: '上海市黄浦区豫园' }, ['Mum', 'Can we get there early, before the crowds?'], ['Dad', 'Happy with 9.']);
  plan(1, 690, 75, 'food', 'Soup dumplings', '小笼包');
  plan(1, 795, 90, 'buffer', 'Rest at the hotel', '回酒店休息');
  plan(1, 930, 105, 'sight', 'Walk along Wukang Road', '武康路');
  plan(1, 1080, 90, 'sight', 'The Bund at dusk', '外滩', { place: 'Zhongshan East 1st Road', placeZh: '上海市黄浦区中山东一路', notes: 'Stay for the lights across the river.' });
  plan(2, 540, 270, 'transit', 'Fast train to Beijing', '上海虹桥站 到 北京南站', {}, ['Dad', 'Bring snacks for the train.']);
  plan(2, 870, 30, 'hotel', 'Check in', '酒店办理入住');
  plan(2, 1080, 90, 'food', 'Peking duck', '北京烤鸭');
  plan(3, 510, 210, 'sight', 'Forbidden City', '故宫博物院', { place: '4 Jingshan Front Street, Beijing', placeZh: '北京市东城区景山前街4号', notes: 'Bring passports.' });
  plan(3, 735, 60, 'food', 'Noodles for lunch', '炸酱面');
  plan(3, 840, 75, 'sight', 'Jingshan Park viewpoint', '景山公园');
  plan(4, 480, 360, 'sight', 'Great Wall at Mutianyu', '慕田峪长城', { placeZh: '北京市怀柔区慕田峪长城' });
  plan(4, 1080, 90, 'flight', 'Head to the airport', '北京首都国际机场');
  plan(null, 600, 120, 'sight', 'Shanghai Museum', '上海博物馆', { notes: 'Good for a rainy day.' }, ['Mum', 'Yes please!']);
  plan(null, 600, 90, 'sight', 'Temple of Heaven', '天坛公园');
  plan(null, 1080, 75, 'food', 'Hotpot', '火锅');
  return out;
}
