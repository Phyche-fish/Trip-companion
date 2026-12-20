import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const svg = readFileSync('public/icon.svg', 'utf8');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
for (const [name, s] of [['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<style>body{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${svg}`);
  await p.screenshot({ path: `public/${name}.png` });
}
await b.close();
