// Takes real screenshots of the dashboard (running on test data) for the presentation video.
// Usage: node docs/video/capture.mjs http://127.0.0.1:4399
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(new URL('../../package.json', import.meta.url));
const { chromium } = require('playwright');
const base = process.argv[2] ?? 'http://127.0.0.1:4399';
const out = new URL('./shots/', import.meta.url);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 560, height: 1000 }, deviceScaleFactor: 2 });
const shot = (name) => p.screenshot({ path: new URL(name + '.png', out).pathname.slice(1), fullPage: true });
const idle = async (maxMin) => { // wait until no background job is running
  for (let i = 0; i < maxMin * 20; i++) { await p.waitForTimeout(3000); try { await p.reload({ timeout: 90000 }); } catch { continue; } if (!(await p.locator('.jobs').count())) return; }
  throw new Error('job did not finish');
};
if (process.argv[3] === 'resume') await p.goto(base + '/suche?s=1');
else {
  await p.goto(base + '/suche');
  await p.fill('input[name=city]', 'Siegen');
  await shot('a-suche');
  await p.click('button.acc');
  await p.waitForURL(/s=\d+/);
  await shot('b-pruefung-laeuft');
  await idle(12);
  await shot('c-treffer');
}
for (let i = 0; i < 4; i++) { // the speed gate (90) can fail on a busy computer: build again, like a user would
  await p.locator('article.shop', { hasText: 'Café Muster' }).locator('button.go').click();
  await p.waitForTimeout(6000); await p.reload();
  await shot('d-bau-laeuft');
  await idle(12);
  if (await p.locator('article.shop', { hasText: 'Café Muster' }).locator('a', { hasText: 'Ansehen' }).count()) break;
  await shot('d-check-nicht-bestanden');
}
await shot('e-gebaut');
await p.locator('article.shop', { hasText: 'Café Muster' }).locator('a', { hasText: 'Ansehen' }).click();
await p.fill('textarea[name=notes]', 'Titelbild heller, Samstag bis 20 Uhr ergänzen');
await shot('f-pruefen');
const r = await p.locator('button[value=offer]').boundingBox();
writeFileSync(new URL('rects.json', out).pathname.slice(1), JSON.stringify({ offer: r, width: 560 }));
await p.click('button[value=offer]');
await p.waitForURL(/drafts/);
await shot('g-freigabe');
await p.goto(base + '/'); await shot('h-uebersicht');
await p.goto(base + '/einrichtung'); await shot('i-einrichtung');
await b.close(); console.log('ok');
