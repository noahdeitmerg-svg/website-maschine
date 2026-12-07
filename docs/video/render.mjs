// Renders spot.html frame by frame (deterministic: every animation is seeked to t).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(new URL('../../package.json', import.meta.url));
const { chromium } = require('playwright');
const dir = new URL('.', import.meta.url);
const out = process.argv[2]; const only = process.argv[3] && !process.argv[3].startsWith('from:') ? process.argv[3].split(',').map(Number) : undefined;
mkdirSync(out, { recursive: true });
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto(new URL('spot.html', dir).href); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
const FPS = 30, TOTAL = 92.5, N = Math.round(TOTAL * FPS);
const from = process.argv[3]?.startsWith('from:') ? +process.argv[3].slice(5) : 0;
const frames = from ? [...Array(N).keys()].filter((f) => f >= from) : only ? only.map((s) => Math.round(s * FPS)) : [...Array(N).keys()];
for (const f of frames) {
  await p.evaluate((t) => window.setT(t), f / FPS);
  await p.screenshot({ path: `${out}/f${String(f).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 93 });
}
console.log('frames', frames.length); await b.close();
