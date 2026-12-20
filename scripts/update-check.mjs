// Version A is installed, version B is uploaded, the app is reopened: B must appear with no tap.
import { chromium } from 'playwright-core'; import { spawn, execSync } from 'node:child_process'; import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const dir = '/tmp/up/app'; execSync(`rm -rf /tmp/up && mkdir -p /tmp/up && cp -r ${process.argv[2]} ${dir}`);
const w = spawn('python3', ['-m', 'http.server', '4344', '-d', '/tmp/up'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }), c = await b.newContext({ viewport: { width: 390, height: 844 } });
const open = async () => { const p = await c.newPage(); await p.goto('http://localhost:4344/app/'); await p.getByText('Yu Garden').waitFor(); return p; };
let p = await open(); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1000); await p.getByRole('checkbox').first().click(); await p.waitForTimeout(400); await p.close();
const release = (from, to) => { const old = readFileSync(`${dir}/index.html`, 'utf8'); writeFileSync(`${dir}/index.html`, old.replace(`<title>${from}<`, `<title>${to}<`)); let sw = readFileSync(`${dir}/sw.js`, 'utf8'); sw = sw.replace(/(url:["'`]index\.html["'`],revision:["'`])[^"'`]+/, `$1${to}`).replace(/(revision:["'`])[^"'`]+(["'`],url:["'`]index\.html)/, `$1${to}$2`); if (!sw.includes(to)) throw new Error('could not fake a release'); writeFileSync(`${dir}/sw.js`, sw); };
release('Trip Companion', 'VersionB'); p = await open(); await p.waitForFunction(() => document.title === 'VersionB', null, { timeout: 15000 }); await p.getByText('Yu Garden').waitFor();
console.log('ok  reopening the app installs the new version with no tap; ticks kept:', await p.locator('.bubble.done').count() === 1);
await p.locator('.bubble .body').first().click(); await p.getByLabel('Write a comment').fill('half-written'); release('VersionB', 'VersionC');
await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update())); await p.waitForTimeout(3000);
console.log('ok  typing is not interrupted:', await p.title() === 'VersionB' && await p.getByLabel('Write a comment').inputValue() === 'half-written');
await p.close(); p = await open(); await p.waitForFunction(() => document.title === 'VersionC', null, { timeout: 15000 }); console.log('ok  and it arrives on the next opening');
await b.close(); w.kill();
