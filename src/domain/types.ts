export type Category = 'flight' | 'transit' | 'hotel' | 'sight' | 'food' | 'buffer';
interface Base { by?: string; deleted?: boolean }
export interface TripData extends Base { title: string; startDate: string; dayCount: number; tz: string; isSample?: boolean }
/** `day: null` means it is still an idea. Times are minutes after midnight, local to the trip. */
export interface PlanData extends Base {
  tripId: string; day: number | null; start: number; dur: number; category: Category;
  title: string; titleZh: string; place: string; placeZh: string; notes: string; done: boolean; doneBy?: string;
}
export interface CommentData extends Base { tripId: string; planId: string; text: string; name: string; at: number }
export interface PersonData extends Base { name: string; host?: boolean; removed?: boolean }
export interface Kinds { trip: TripData; plan: PlanData; comment: CommentData; person: PersonData }
export type Kind = keyof Kinds;
export type Item = { [K in Kind]: { id: string; kind: K; data: Kinds[K] } }[Kind];
export type Trip = TripData & { id: string };
export type Plan = PlanData & { id: string };
export type Comment = CommentData & { id: string };
export type Person = PersonData & { id: string };
export interface Op { id: string; kind: Kind; patch: Record<string, unknown> }
export interface Family { url: string; key: string; code: string }
export interface Me { id: string; name: string }
export const MAX_DAYS = 90, MIN_DUR = 30, SNAP = 15, DAY_END = 1440;
