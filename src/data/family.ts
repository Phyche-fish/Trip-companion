import type { Family, Item, Op } from '../domain/types';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 letters, none that look alike
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(20))].map((b) => ALPHABET[b % 32]).join('');

const HOST = import.meta.env.VITE_TEST_SERVER ? /^http:\/\/localhost:\d+$/ : /^https:\/\/[a-z0-9]+\.supabase\.co$/;
export function checkProject(rawUrl: string, rawKey: string): { url: string; key: string } | string {
  const key = rawKey.trim();
  let url = rawUrl.trim();
  try { url = new URL(/^https?:/.test(url) ? url : `https://${url}`).origin; } catch { /* reported below */ }
  if (!HOST.test(url)) return 'The project address should look like https://abcd1234.supabase.co.';
  if (!key) return 'Paste the publishable key too.';
  let role = '';
  try { role = JSON.parse(atob(key.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))).role; } catch { /* not an older-style key */ }
  if (key.startsWith('sb_secret_') || role === 'service_role') return "That's the secret key, which must never be shared. Use the publishable key instead.";
  if (!key.startsWith('sb_publishable_') && role !== 'anon') return 'That doesn\'t look like a publishable key. It starts with "sb_publishable_".';
  return { url, key };
}

const b64 = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const inviteLink = (f: Family, base: string) => `${base}#join=${b64(JSON.stringify([f.url, f.key, f.code]))}`;
/** The icon's own link also carries the person's name, so it opens straight to the plan. */
export const withName = (link: string, name: string) => `${link}&name=${encodeURIComponent(name)}`;
export function readName(text: string) { try { return decodeURIComponent(/#join=[A-Za-z0-9_-]+&name=([^&]+)/.exec(text)?.[1] ?? '').slice(0, 30); } catch { return ''; } }
export function readInvite(text: string): Family | null {
  const m = /#join=([A-Za-z0-9_-]+)/.exec(text);
  if (!m) return null;
  try {
    const [u, k, code] = JSON.parse(atob(m[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    const ok = checkProject(String(u), String(k));
    return typeof ok === 'string' || !/^[A-Z2-9]{20}$/.test(code) ? null : { ...ok, code };
  } catch { return null; }
}

export type Trouble = 'offline' | 'setup' | 'key' | 'gone' | 'server';
export class SyncError extends Error { constructor(public why: Trouble) { super(why); } }
export const EXPLAIN: Record<Trouble, string> = {
  offline: "Can't reach the family plan right now. Your changes are saved on this phone and will be sent later.",
  setup: 'The sharing script has not been run in this Supabase project yet.',
  key: "Supabase didn't accept the key. Check that you copied all of it.",
  gone: "This family plan doesn't exist any more. Ask for a new link.",
  server: 'The family plan had a problem. The app will keep trying.',
};

async function rpc(f: Pick<Family, 'url' | 'key'>, fn: string, body: unknown) {
  let r: Response;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15_000);
  try {
    r = await fetch(`${f.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: f.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal, cache: 'no-store' });
    const text = await r.text();
    if (r.ok) return text ? JSON.parse(text) : null;
    throw new SyncError(/tc_not_found/.test(text) ? 'gone' : r.status === 404 ? 'setup' : r.status === 401 || r.status === 403 ? 'key' : 'server');
  } catch (e) {
    throw e instanceof SyncError ? e : new SyncError('offline');
  } finally { clearTimeout(timer); }
}
export const createFamily = (f: Family) => rpc(f, 'tc_create', { p_code: f.code }) as Promise<null>;
export const exchange = (f: Family, since: number, ops: Op[]) => rpc(f, 'tc_sync', { p_code: f.code, p_since: since, p_ops: ops }) as Promise<{ rev: number; items: Item[] }>;
