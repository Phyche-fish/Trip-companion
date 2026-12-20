import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Item, Op } from '../domain/types';

interface Schema extends DBSchema {
  items: { key: string; value: Item };
  outbox: { key: number; value: Op }; // changes the family server has not confirmed yet
  meta: { key: string; value: unknown };
}
export interface Store {
  durable: boolean;
  items(): Promise<Item[]>;
  apply(ops: Op[], queue: boolean): Promise<void>;
  pending(limit: number): Promise<{ keys: number[]; ops: Op[] }>;
  /** Records a finished sync: forgets sent changes, then layers unsent ones back on top. */
  settle(sent: number[], incoming: Item[], rev: number): Promise<void>;
  reset(items: Item[], meta: Record<string, unknown>): Promise<void>;
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
}
const merged = (cur: Item | undefined, op: Op) => ({ id: op.id, kind: op.kind, data: { ...cur?.data, ...op.patch } }) as Item;

export async function openStore(name = 'trip-family'): Promise<Store> {
  // Add an `if (from < N)` step for each change and never edit an old one.
  const db: IDBPDatabase<Schema> = await openDB<Schema>(name, 1, {
    upgrade(d, from) {
      if (from < 1) { d.createObjectStore('items', { keyPath: 'id' }); d.createObjectStore('outbox', { autoIncrement: true }); d.createObjectStore('meta'); }
    },
  });
  return {
    durable: true,
    items: () => db.getAll('items'),
    async apply(ops, queue) {
      const tx = db.transaction(['items', 'outbox'], 'readwrite');
      for (const op of ops) {
        await tx.objectStore('items').put(merged(await tx.objectStore('items').get(op.id), op));
        if (queue) await tx.objectStore('outbox').add(op);
      }
      await tx.done;
    },
    async pending(limit) {
      const tx = db.transaction('outbox');
      const [keys, ops] = await Promise.all([tx.store.getAllKeys(null, limit), tx.store.getAll(null, limit)]);
      return { keys, ops };
    },
    async settle(sent, incoming, rev) {
      const tx = db.transaction(['items', 'outbox', 'meta'], 'readwrite');
      for (const k of sent) await tx.objectStore('outbox').delete(k);
      const left = await tx.objectStore('outbox').getAll();
      for (const item of incoming) await tx.objectStore('items').put(left.filter((o) => o.id === item.id).reduce<Item>(merged, item));
      await tx.objectStore('meta').put(rev, 'since');
      await tx.done;
    },
    async reset(items, meta) {
      const tx = db.transaction(['items', 'outbox', 'meta'], 'readwrite');
      await tx.objectStore('items').clear(); await tx.objectStore('outbox').clear();
      for (const i of items) await tx.objectStore('items').put(i);
      for (const [k, v] of Object.entries(meta)) await tx.objectStore('meta').put(v, k);
      await tx.done;
    },
    get: async <T,>(k: string) => (await db.get('meta', k)) as T | undefined,
    async set(k, v) { await db.put('meta', v, k); },
  };
}

/** Only for browsers that refuse storage. The app says so on screen. */
export function memoryStore(): Store {
  let items = new Map<string, Item>(), out = new Map<number, Op>(), n = 0;
  const meta = new Map<string, unknown>();
  return {
    durable: false,
    items: async () => [...items.values()],
    async apply(ops, queue) { for (const op of ops) { items.set(op.id, merged(items.get(op.id), op)); if (queue) out.set(++n, op); } },
    async pending(limit) { const e = [...out].slice(0, limit); return { keys: e.map((x) => x[0]), ops: e.map((x) => x[1]) }; },
    async settle(sent, incoming, rev) { sent.forEach((k) => out.delete(k)); for (const i of incoming) items.set(i.id, [...out.values()].filter((o) => o.id === i.id).reduce<Item>(merged, i)); meta.set('since', rev); },
    async reset(list, m) { items = new Map(list.map((i) => [i.id, i])); out = new Map(); for (const [k, v] of Object.entries(m)) meta.set(k, v); },
    get: async <T,>(k: string) => meta.get(k) as T | undefined,
    async set(k, v) { meta.set(k, v); },
  };
}
