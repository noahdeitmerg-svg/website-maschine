// Step 5 quality gate: serve dist locally, screenshot 390 + 1440, check internal links, Lighthouse mobile.
// Usage: node scripts/check-site.ts --slug x   |   --dir path/to/dist [--min 90]
import { createServer, type Server } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { ROOT } from './lib/config.ts';
import { runLighthouse } from './lib/inspect.ts';
import { arg, playwright } from './lib/util.ts';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml' };

function serve(dir: string): Promise<{ server: Server; url: string }> {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '');
    let file = join(dir, path);
    try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); } catch { /* 404 below */ }
    try {
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000' }).end(await readFile(file));
    } catch { res.writeHead(404, { 'Content-Type': 'text/html' }).end(await readFile(join(dir, '404.html')).catch(() => 'not found')); }
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => {
    const a = server.address() as { port: number };
    r({ server, url: `http://127.0.0.1:${a.port}` });
  }));
}

export type CheckResult = { ok: boolean; lighthouse: Awaited<ReturnType<typeof runLighthouse>>; brokenLinks: string[]; consoleErrors: string[]; overflow: string[]; screenshots: string[] };

export async function checkSite(dist: string, shotsDir: string, min = 90): Promise<CheckResult> {
  const { server, url } = await serve(dist);
  const { chromium } = playwright();
  const browser = await chromium.launch();
  const brokenLinks: string[] = [];
  const consoleErrors: string[] = [];
  const overflow: string[] = [];
  const screenshots: string[] = [];
  try {
    // crawl internal pages
    const seen = new Set<string>(['/']);
    const queue = ['/'];
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('console', (m: import('playwright').ConsoleMessage) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e: Error) => consoleErrors.push(e.message));
    while (queue.length) {
      const p = queue.shift()!;
      const resp = await page.goto(url + p, { waitUntil: 'load' });
      if (!resp || resp.status() >= 400) { brokenLinks.push(p); continue; }
      const hrefs = await page.$$eval('a[href], link[href], img[src], script[src]', (els: Element[]) =>
        els.map((e: Element) => e.getAttribute('href') ?? e.getAttribute('src') ?? ''));
      for (const h of hrefs) {
        if (!h.startsWith('/') || h.startsWith('//')) continue;
        const clean = h.split('#')[0].split('?')[0] || '/';
        if (seen.has(clean)) continue;
        seen.add(clean);
        if (clean.endsWith('/') || !extname(clean)) queue.push(clean);
        else {
          const r = await fetch(url + clean);
          if (!r.ok) brokenLinks.push(clean);
        }
      }
    }
    await ctx.close();

    // screenshots + horizontal overflow per viewport
    for (const [w, h, name] of [[390, 844, 'mobile'], [1440, 900, 'desktop']] as const) {
      const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 500, hasTouch: w < 500 });
      const pg = await c.newPage();
      for (const p of ['/', '/cardapio/']) {
        await pg.goto(url + p, { waitUntil: 'load' });
        await pg.evaluate(async () => { // trigger reveal animations
          for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
          document.querySelectorAll('.reveal').forEach((e) => e.classList.add('is-in'));
          window.scrollTo(0, 0);
        });
        await pg.waitForTimeout(900);
        if (await pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) overflow.push(`${name}${p}`);
        const file = join(shotsDir, `${name}${p === '/' ? '' : p.replace(/\//g, '-').replace(/-$/, '')}.png`);
        await pg.screenshot({ path: file, fullPage: true });
        if (p === '/') await pg.screenshot({ path: join(shotsDir, `${name}-top.png`) });
        screenshots.push(file);
      }
      await c.close();
    }
  } finally {
    await browser.close();
  }
  const lighthouse = await runLighthouse(url + '/');
  server.close();
  const ok = (lighthouse.perf ?? 0) >= min && brokenLinks.length === 0 && overflow.length === 0 && consoleErrors.length === 0;
  return { ok, lighthouse, brokenLinks, consoleErrors, overflow, screenshots };
}

if (process.argv[1]?.endsWith('check-site.ts')) {
  const slug = arg('slug');
  const dist = arg('dir') ?? (slug ? join(ROOT, 'sites', slug, 'dist') : '');
  if (!dist) { console.error('--slug oder --dir angeben'); process.exit(2); }
  const shots = join(dirname(dist), 'check');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(shots, { recursive: true });
  const r = await checkSite(dist, shots, Number(arg('min', '90')));
  console.log(JSON.stringify({ ok: r.ok, lighthouse: r.lighthouse, brokenLinks: r.brokenLinks, overflow: r.overflow, consoleErrors: r.consoleErrors }, null, 2));
  process.exit(r.ok ? 0 : 1);
}
