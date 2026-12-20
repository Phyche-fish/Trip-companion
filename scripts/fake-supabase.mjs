// Stands in for Supabase's web API in tests: same address shape, real Postgres behind it.
import http from 'node:http'; import pg from 'pg';
const pool = new pg.Pool({ host: '/tmp', port: 5544, user: 'postgres', max: 8 });
export let down = false; export const setDown = (v) => { down = v; };
export const query = (q, a) => pool.query(q, a);
export const server = http.createServer(async (q, r) => {
  const h = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Content-Type': 'application/json' };
  if (down) return q.destroy();
  if (q.method === 'OPTIONS') return r.writeHead(204, h).end();
  let body = ''; for await (const c of q) body += c;
  const fn = /^\/rest\/v1\/rpc\/(tc_create|tc_sync)$/.exec(q.url)?.[1];
  if (!fn) return r.writeHead(404, h).end('{}');
  if (q.headers.apikey !== 'sb_publishable_test') return r.writeHead(401, h).end('{}');
  const b = JSON.parse(body), c = await pool.connect();
  try {
    await c.query('set role anon');
    const x = fn === 'tc_create' ? await c.query('select tc_create($1) v', [b.p_code]) : await c.query('select tc_sync($1,$2,$3::jsonb) v', [b.p_code, b.p_since, JSON.stringify(b.p_ops)]);
    r.writeHead(200, h).end(JSON.stringify(x.rows[0].v));
  } catch (e) { r.writeHead(400, h).end(JSON.stringify({ message: e.message })); }
  finally { await c.query('reset role').catch(() => {}); c.release(); }
});
export const stop = () => { server.close(); server.closeAllConnections(); return pool.end(); };
