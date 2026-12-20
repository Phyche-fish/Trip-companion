// Two phones, one trip. Needs Postgres on /tmp:5544 with supabase/setup.sql loaded.
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import assert from 'node:assert/strict';
import { server, setDown, stop, query } from './fake-supabase.mjs';
const [root = '/tmp/www', shots = '/tmp/shots'] = process.argv.slice(2);
const web = spawn('python3', ['-m', 'http.server', '4321', '-d', root], { stdio: 'ignore' });
server.listen(5400); await new Promise((r) => setTimeout(r, 900));
const url = 'http://localhost:4321/trip/', errors = [], outside = [];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
async function phone(hash = '') {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Australia/Sydney', permissions: ['clipboard-read', 'clipboard-write'] });
  ctx.on('request', (r) => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) outside.push(r.url()); });
  await ctx.addInitScript(() => { delete Navigator.prototype.share; });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load|ERR_/.test(m.text()) && errors.push(m.text()));
  await p.goto(url + hash); p.cdp = await ctx.newCDPSession(p); return p;
}
const ok = (s) => console.log('ok  ' + s);
const shot = async (p, n) => { await p.waitForTimeout(600); await p.screenshot({ path: `${shots}/${n}.png` }); };
const touch = (p, type, x, y) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const bubble = (p, t) => p.locator('.bubble', { hasText: t }).first();
const time = (p, t) => bubble(p, t).locator('.time').innerText().then((s) => s.slice(0, 14));
async function drag(p, loc, dy, { hold = 300, pause, to } = {}) {
  await loc.evaluate((e) => { const r = e.getBoundingClientRect(); if (r.top < 240 || r.bottom > 640) e.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(80);
  const r = await loc.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  dy = dy * 2 / 1.5; await touch(p, 'touchStart', x, y); await p.waitForTimeout(hold);
  const tx = to?.x ?? x, ty = to?.y ?? y + dy;
  for (let i = 1; i <= 12; i++) { await touch(p, 'touchMove', x + (tx - x) * i / 12, y + (ty - y) * i / 12); await p.waitForTimeout(16); }
  if (pause) await pause(); await touch(p, 'touchEnd'); await p.waitForTimeout(450);
}
const tab = (p, n) => p.getByRole('navigation').getByRole('button', { name: n }).click();
const small = (p) => p.evaluate(() => [...document.querySelectorAll('button,select,input,textarea')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !e.closest('label.cat,label.switch') && !e.matches('.pull') && (r.height < 41 || r.width < 44); }).map((e) => `${e.className} ${e.textContent.slice(0, 20)} ${e.getBoundingClientRect().height}`));

// --- one phone: the day
const mum = await phone(); await bubble(mum, 'Yu Garden').waitFor(); await shot(mum, 'a-day'); assert.deepEqual(await small(mum), []);
assert.equal(await time(mum, 'Yu Garden'), '09:00 to 11:00');
await drag(mum, bubble(mum, 'Yu Garden').locator('.grip'), 90, { pause: () => shot(mum, 'b-drag') });
assert.equal(await time(mum, 'Yu Garden'), '10:00 to 12:00'); assert.equal(await time(mum, 'Soup'), '12:00 to 13:15'); assert.equal(await time(mum, 'Rest'), '13:15 to 14:45'); assert.equal(await time(mum, 'Wukang'), '15:30 to 17:15'); ok('drag by the handle, later plans slide only as far as needed');
await mum.getByRole('button', { name: 'Undo' }).click(); await mum.waitForTimeout(400); assert.equal(await time(mum, 'Yu Garden'), '09:00 to 11:00'); assert.equal(await time(mum, 'Soup'), '11:30 to 12:45'); ok('undo puts everything back');
await drag(mum, bubble(mum, 'Yu Garden').locator('.body'), -45); assert.equal(await time(mum, 'Yu Garden'), '08:30 to 10:30'); ok('hold anywhere on a bubble, then drag');
const s0 = await mum.evaluate(() => document.querySelector('main').scrollTop); await drag(mum, bubble(mum, 'Soup').locator('.body'), -120, { hold: 0 });
assert.equal(await time(mum, 'Soup'), '11:30 to 12:45'); assert.ok(await mum.evaluate(() => document.querySelector('main').scrollTop) > s0); ok('a quick swipe scrolls and moves nothing');
await drag(mum, bubble(mum, 'Yu Garden').locator('.pull'), 45); assert.equal(await time(mum, 'Yu Garden'), '08:30 to 11:00'); ok('pull the bottom edge to change how long');
await bubble(mum, 'Yu Garden').getByRole('checkbox').tap(); await mum.waitForTimeout(300); assert.equal(await bubble(mum, 'Yu Garden').getByRole('checkbox').getAttribute('aria-checked'), 'true'); ok('tick off'); 
const d4 = await mum.locator('[data-day="3"]').boundingBox(); await drag(mum, bubble(mum, 'Soup').locator('.grip'), 0, { to: { x: d4.x + 20, y: d4.y + 20 }, pause: () => shot(mum, 'c-otherday') });
assert.equal(await bubble(mum, 'Soup').count(), 0); await mum.locator('[data-day="3"]').click(); await bubble(mum, 'Soup').waitFor(); ok('drag onto a day to move it there'); await mum.locator('[data-day="1"]').click();
await mum.reload(); await bubble(mum, 'Yu Garden').waitFor(); assert.equal(await time(mum, 'Yu Garden'), '08:30 to 11:00'); ok('kept after closing and reopening');

// --- sharing
await tab(mum, 'Family'); await shot(mum, 'd-family-off'); await mum.getByRole('button', { name: 'Set up sharing' }).click(); await shot(mum, 'e-setup');
await mum.getByLabel('Project URL').fill('http://localhost:5400'); await mum.getByLabel('Publishable key').fill('sb_publishable_test'); await mum.getByLabel('Your name').fill('Mei'); await mum.getByRole('button', { name: 'Start sharing' }).click();
await mum.getByText('Up to date').waitFor(); await mum.getByRole('button', { name: 'Invite someone' }).click(); await mum.getByText('Invite link copied').waitFor();
const link = await mum.evaluate(() => navigator.clipboard.readText());
const kid = await phone(link.slice(link.indexOf('#'))); await kid.getByLabel('Your name').fill('Leo'); await shot(kid, 'f-join'); await kid.getByRole('button', { name: 'Join 加入' }).click(); await kid.getByText("You're in").waitFor();
await mum.locator('.people li', { hasText: 'Leo' }).waitFor({ timeout: 8000 }); ok('a second phone joins by link'); assert.equal(await kid.evaluate(() => location.hash), '');
await tab(kid, 'Plan'); await kid.locator('[data-day="1"]').click(); assert.equal(await time(kid, 'Yu Garden'), '08:30 to 11:00');
await tab(mum, 'Plan'); await mum.locator('[data-day="1"]').click();
let t = Date.now(); await drag(mum, bubble(mum, 'Wukang').locator('.grip'), 45); await kid.waitForFunction(() => [...document.querySelectorAll('.bubble')].some((e) => /Wukang/.test(e.innerText) && /16:00 to/.test(e.innerText)), null, { timeout: 8000 }); ok(`a move shows on the other phone (${((Date.now() - t) / 1000).toFixed(1)} s)`);
await bubble(kid, 'Bund').locator('.body').click(); await kid.getByLabel('Write a comment').fill('Can we get ice cream? 🍦 <b>'); await kid.getByRole('button', { name: 'Send comment' }).click(); await mum.getByText('Leo commented on The Bund').waitFor({ timeout: 8000 });
await shot(mum, 'g-toast'); await bubble(mum, 'Bund').locator('.body').click(); await mum.getByText('ice cream? 🍦 <b>').waitFor(); await mum.getByLabel('Write a comment').fill('Yes!'); await mum.getByRole('button', { name: 'Send comment' }).click(); await kid.getByRole('dialog').getByText('Yes!').waitFor({ timeout: 8000 }); await shot(kid, 'h-comments'); ok('comments go both ways while the plan is open');
await mum.keyboard.press('Escape'); await kid.keyboard.press('Escape');
// same plan, both offline, different fields
setDown(true); await mum.waitForTimeout(400);
await bubble(mum, 'Rest').getByRole('checkbox').tap(); await bubble(kid, 'Rest').locator('.body').click(); await kid.getByRole('button', { name: 'Edit' }).click(); await kid.getByLabel('Name', { exact: true }).fill('Nap time'); await kid.getByRole('button', { name: 'Save' }).click();
await tab(kid, 'Family'); await kid.getByText("Can't reach the family plan").waitFor({ timeout: 20000 }); await kid.reload(); await kid.locator('[data-day="1"]').click(); await bubble(kid, 'Nap time').waitFor();
setDown(false); await mum.evaluate(() => dispatchEvent(new Event('online'))); await kid.evaluate(() => dispatchEvent(new Event('online')));
for (const p of [mum, kid]) await p.waitForFunction(() => [...document.querySelectorAll('.bubble.done')].some((e) => /Nap time/.test(e.innerText)), null, { timeout: 35000 }); ok('both changed one plan with no connection, and both changes survived');
await bubble(kid, 'Nap time').locator('.body').click(); await kid.getByRole('button', { name: 'Edit' }).click(); await kid.getByRole('button', { name: 'Delete' }).click(); await bubble(mum, 'Nap time').waitFor({ state: 'detached', timeout: 8000 }); await kid.getByRole('button', { name: 'Undo' }).click(); await bubble(mum, 'Nap time').waitFor({ timeout: 8000 }); ok('delete and undo reach everyone');
await mum.getByRole('button', { name: 'All', exact: true }).click(); await shot(mum, 'i-all'); await tab(mum, 'Ideas'); await shot(mum, 'j-ideas'); await mum.getByRole('button', { name: 'Add to a day' }).first().click(); await shot(mum, 'k-edit'); await mum.keyboard.press('Escape'); await tab(mum, 'Family'); await shot(mum, 'l-family'); assert.deepEqual(await small(mum), []);
await mum.getByRole('button', { name: 'Trip details' }).click(); await mum.getByRole('button', { name: 'Delete this trip' }).click(); await mum.getByRole('button', { name: 'Delete trip', exact: true }).click(); await mum.getByRole('button', { name: 'Undo' }).click(); await tab(mum, 'Plan'); await mum.getByRole('heading', { name: 'Shanghai and Beijing' }).waitFor(); ok('deleting a trip can be undone');
await mum.getByRole('button', { name: 'Trip details' }).click(); await mum.getByRole('button', { name: 'New trip' }).click(); await mum.getByLabel('Trip name').fill('Xi’an'); await mum.getByRole('button', { name: 'Create trip' }).click(); await mum.getByRole('heading', { name: 'Xi’an' }).waitFor(); await mum.getByRole('button', { name: /^Day 1/ }).first().click(); await shot(mum, 'm-empty');
await tab(mum, 'Family');
assert.equal(await kid.evaluate(() => 0), 0); await tab(kid, 'Family'); assert.equal(await kid.getByRole('button', { name: /^Remove/ }).count(), 0); ok('only the host sees Remove');
await mum.getByRole('button', { name: 'Remove Leo' }).click(); await shot(mum, 'n-remove'); await mum.getByRole('button', { name: 'Remove', exact: true }).click();
await kid.getByText('The host removed you').waitFor({ timeout: 9000 }); await kid.getByRole('button', { name: 'Join with a family link' }).waitFor(); await tab(kid, 'Plan'); assert.equal(await kid.getByText('Nap time').count(), 0); assert.equal(await mum.locator('.people li').count(), 1); ok('removing someone takes the plan off their phone');
await tab(kid, 'Family'); await kid.getByRole('button', { name: 'Join with a family link' }).click(); await kid.getByLabel('Family link').fill(link); await kid.getByRole('button', { name: 'Join', exact: true }).click(); await mum.locator('.people li', { hasText: 'Leo' }).waitFor({ timeout: 9000 }); await kid.waitForTimeout(4000); assert.equal(await kid.locator('.people li').count(), 2); ok('they can come back with the same link');
await query("update tc_items set data = data - 'host' where kind='person'"); await query('update tc_families set rev = rev + 1'); await query('update tc_items i set rev = f.rev from tc_families f where f.id = i.family_id'); // a family made by the previous version
await mum.getByRole('button', { name: 'Make me the host' }).click({ timeout: 9000 }); await mum.getByRole('button', { name: 'Remove Leo' }).waitFor(); ok('an existing family can choose its host');
for (const p of [mum, kid]) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
// --- invited on an iPhone: Safari page, then the icon made from it
const iphone = async (ua, opts = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: ua, storageState: undefined }); if (opts.icon) await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true })); const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(opts.at ?? link); return p; };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
let dad, iconLink;
{ const p = await iphone(UA); await p.getByLabel('Your name').fill('Gran 奶奶'); await p.getByRole('button', { name: 'Join 加入' }).click(); await p.getByRole('heading', { name: 'Get the app' }).waitFor(); await shot(p, 'p-safari'); iconLink = p.url(); assert.ok(iconLink.startsWith(link + '&name='));
  await p.getByRole('button', { name: 'Not now' }).click(); await p.getByRole('navigation').waitFor(); await p.goto('about:blank'); await p.goto(link); await p.getByRole('navigation').waitFor(); await p.waitForTimeout(500); assert.equal(await p.getByText("What's your name?").count(), 0); ok('iPhone: name, then straight to the two taps; saying not now still works'); }
{ const p = await iphone(UA, { icon: true, at: iconLink }); await p.getByText("You're in").waitFor(); await p.getByRole('navigation').waitFor(); await p.reload(); await p.getByRole('navigation').waitFor(); await mum.waitForTimeout(5000); assert.equal(await mum.locator('.people li', { hasText: 'Gran 奶奶' }).count(), 1); ok('the icon opens straight to the plan as the same person, nothing to type'); }
{ const p = await iphone(UA.replace(' Safari/604.1', ' MicroMessenger/8.0')); await p.getByLabel('Your name').fill('Uncle'); await p.getByRole('button', { name: 'Join 加入' }).click(); await p.getByText('open this in Safari').waitFor(); await shot(p, 'q-wechat'); const s = await iphone(UA, { at: p.url() }); await s.getByRole('heading', { name: 'Get the app' }).waitFor(); ok('WeChat: hands over to Safari without asking for the name again'); }
{ const p = await iphone('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'); await p.getByLabel('Your name').fill('Auntie'); await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = async () => { window.prompted = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); }); await p.getByRole('button', { name: 'Join 加入' }).click(); await p.getByRole('button', { name: 'Install 安装' }).waitFor(); await shot(p, 't-android'); await p.getByRole('button', { name: 'Install 安装' }).click(); await p.getByRole('navigation').waitFor(); assert.ok(await p.evaluate(() => window.prompted)); assert.equal(await p.locator('link[rel=manifest]').count(), 1); ok('Android: one Install button'); }
dad = await iphone(UA, { icon: true }); await dad.getByRole('button', { name: 'Join 加入' }).click(); await dad.getByText('Type your name first').waitFor(); await dad.getByLabel('Your name').fill('Ba'); await shot(dad, 'r-name'); await dad.getByRole('button', { name: 'Join 加入' }).click(); await dad.getByText("You're in").waitFor(); await mum.locator('.people li', { hasText: 'Ba' }).waitFor({ timeout: 9000 }); ok('from the icon, a name is all it takes');
await dad.reload(); await dad.getByRole('navigation').waitFor(); await dad.waitForTimeout(500); assert.equal(await dad.getByText("What's your name?").count() + await dad.getByRole('dialog').count(), 0); ok('opening the icon again goes straight to the plan');
await mum.getByRole('button', { name: 'Remove Ba' }).click(); await mum.getByRole('button', { name: 'Remove', exact: true }).click(); await dad.getByText('The host removed you').waitFor({ timeout: 9000 }); await dad.reload(); await dad.getByRole('button', { name: 'Join them' }).click(); assert.equal(await dad.getByLabel('Family link').inputValue(), link); await dad.getByRole('button', { name: 'Join', exact: true }).click(); await dad.getByText("You're in").waitFor(); ok('someone removed is not let back in unless they choose to');
await mum.getByRole('button', { name: 'Show a QR code' }).click(); await mum.locator('.qr').scrollIntoViewIfNeeded(); await shot(mum, 's-qr'); await mum.locator('.qr').screenshot({ path: `${shots}/qr.png` }); (await import('node:fs')).writeFileSync(`${shots}/link.txt`, link);
// 8 phones pushing at once lose nothing
const code = JSON.parse(Buffer.from(link.split('#join=')[1], 'base64url'))[2];
await Promise.all(Array.from({ length: 8 }, (_, p) => (async () => { for (let i = 0; i < 25; i++) await query('select tc_sync($1,0,$2::jsonb)', [code, JSON.stringify([{ id: 'race', kind: 'plan', patch: { [`f${p}-${i}`]: 1 } }])]); })()));
assert.equal((await query("select count(*)::int n from tc_items i, jsonb_object_keys(i.data) where i.id='race' and i.family_id=(select id from tc_families where code_hash=sha256(convert_to($1,'UTF8')))", [code])).rows[0].n, 200); ok('200 simultaneous changes to one plan, none lost');
await assert.rejects(query("select tc_sync('WRONGCODEWRONGCODE22',0,'[]')")); ok('a wrong family code gets nothing');
console.log('errors:', errors, 'outside requests:', outside.length); assert.equal(errors.length + outside.length, 0);
await b.close(); web.kill(); await stop();
