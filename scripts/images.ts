// Collect a business's own photos from its current website (or import local files, e.g. Higgsfield/AI images),
// optimise them (WebP 1600 + 800) into sites/<slug>/public/img/ and write sites/<slug>/images.json.
// Also suggests the brand colour of the existing site.
// Rule 4: owner photos are only published with consent (brief.images.consent) – without it, build with --local.
// Usage: npm run images -- --slug x [--url https://their-site] [--max 10]
//        npm run images -- --slug x --import <dir> --prefix ai     (AI images → /img/ai-01.webp …)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { ROOT } from './lib/config.ts';
import { getLead, openDb } from './lib/db.ts';
import { arg, playwright } from './lib/util.ts';

type Sharp = typeof import('sharp').default;
const sharp: Sharp = createRequire(import.meta.url)('sharp');

export type FoundImage = { file: string; src: string; page: string; width: number; height: number; alt: string; kind: 'photo' | 'logo' };
export type ImageManifest = { fetchedAt: string; site?: string; accent?: string; images: FoundImage[] };

const SKIP = /(logo|icon|favicon|sprite|avatar|badge|pixel|tracking|spinner|loader|placeholder|emoji|flag|payment|cartao|selo|whatsapp|instagram|facebook)/i;
const MIN_W = 480;

/** Optimise one image buffer into <name>.webp (≤1600 wide) + <name>-800.webp. Returns null if unusable. */
export async function saveImage(buf: Buffer, outDir: string, name: string, opts: { minWidth?: number } = {}): Promise<{ width: number; height: number } | null> {
  const img = sharp(buf, { failOn: 'none' }).rotate();
  const meta = await img.metadata();
  if (!meta.width || !meta.height) return null;
  if (meta.width < (opts.minWidth ?? MIN_W)) return null;
  const ratio = meta.width / meta.height;
  if (ratio > 3.2 || ratio < 0.3) return null; // banners/strips
  const stats = await img.clone().stats();
  if (stats.entropy < 4) return null; // flat colour blocks, mostly text graphics
  mkdirSync(outDir, { recursive: true });
  const big = await img.clone().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer({ resolveWithObject: true });
  writeFileSync(join(outDir, `${name}.webp`), big.data);
  await img.clone().resize({ width: 800, withoutEnlargement: true }).webp({ quality: 74 }).toFile(join(outDir, `${name}-800.webp`));
  return { width: big.info.width, height: big.info.height };
}

async function contactSheet(dir: string, images: FoundImage[], out: string) {
  if (!images.length) return;
  const cell = 260, cols = 4, rows = Math.ceil(images.length / cols);
  const tiles = await Promise.all(images.map(async (im, i) => ({
    input: await sharp(join(dir, im.file.replace(/^\/img\//, ''))).resize(cell - 10, cell - 34, { fit: 'cover' }).toBuffer(),
    left: (i % cols) * cell + 5, top: Math.floor(i / cols) * cell + 5,
  })));
  const labels = images.map((im, i) => `<text x="${(i % cols) * cell + 8}" y="${Math.floor(i / cols) * cell + cell - 10}" font-family="sans-serif" font-size="15" fill="#111">${im.file.replace('/img/', '')} · ${im.width}×${im.height}</text>`).join('');
  await sharp({ create: { width: cols * cell, height: rows * cell, channels: 3, background: '#f3f1ec' } })
    .composite([...tiles, { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cell}" height="${rows * cell}">${labels}</svg>`), left: 0, top: 0 }])
    .jpeg({ quality: 80 }).toFile(out);
}

/** Visit the site (home + a few photo-heavy subpages), collect large photos and the brand colour. */
export async function collectFromWebsite(slug: string, url: string, max = 10): Promise<ImageManifest> {
  const siteDir = join(ROOT, 'sites', slug);
  const imgDir = join(siteDir, 'public', 'img');
  const { chromium } = playwright();
  const browser = await chromium.launch();
  const found: FoundImage[] = [];
  const seen = new Set<string>();
  let accent: string | undefined;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR' });
    const page = await ctx.newPage();
    const pages = [url];
    for (let p = 0; p < pages.length && p < 4 && found.length < max; p++) {
      try {
        await page.goto(pages[p], { waitUntil: 'domcontentloaded', timeout: 30_000 });
        await page.waitForTimeout(1500);
        // lazy images: scroll through once
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
        });
        await page.waitForTimeout(800);
      } catch { continue; }
      const data = await page.evaluate(() => {
        const abs = (u: string) => { try { return new URL(u, location.href).href; } catch { return ''; } };
        const out: { src: string; alt: string; w: number; h: number; logo: boolean }[] = [];
        const og = document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content;
        if (og) out.push({ src: abs(og), alt: '', w: 1200, h: 630, logo: false });
        for (const img of Array.from(document.images)) {
          const r = img.getBoundingClientRect();
          const hint = `${img.currentSrc} ${img.alt} ${img.className} ${img.closest('header,[class*=logo]') ? 'logo' : ''}`;
          out.push({ src: abs(img.currentSrc || img.src), alt: img.alt || '', w: Math.max(r.width, img.naturalWidth), h: Math.max(r.height, img.naturalHeight), logo: /logo/i.test(hint) });
        }
        for (const el of Array.from(document.querySelectorAll<HTMLElement>('section,div,header,figure,a'))) {
          const bg = getComputedStyle(el).backgroundImage;
          const m = /url\(["']?(.+?)["']?\)/.exec(bg);
          const r = el.getBoundingClientRect();
          if (m && r.width >= 400 && r.height >= 250) out.push({ src: abs(m[1]), alt: el.getAttribute('aria-label') ?? '', w: r.width, h: r.height, logo: false });
        }
        const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content ?? '';
        const colors: Record<string, number> = {};
        for (const el of Array.from(document.querySelectorAll<HTMLElement>('a,button,[class*=btn],[class*=button],header,nav'))) {
          const c = getComputedStyle(el).backgroundColor;
          if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') colors[c] = (colors[c] ?? 0) + 1;
        }
        const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]')).map((a) => a.href)
          .filter((h) => h.startsWith(location.origin) && /galeria|gallery|fotos|photos|sobre|about|cardapio|menu|ambiente|espaco/i.test(h));
        return { out, theme, colors, links };
      });
      if (p === 0) {
        accent = pickAccent(data.theme, data.colors);
        for (const l of data.links) if (!pages.includes(l.split('#')[0])) pages.push(l.split('#')[0]);
      }
      for (const c of data.out) {
        const key = c.src.split('?')[0];
        if (!c.src.startsWith('http') || seen.has(key) || /\.svg(\?|$)/i.test(c.src) || c.logo || SKIP.test(c.src) || c.w < 300) continue;
        seen.add(key);
        if (found.length >= max) break;
        try {
          const res = await ctx.request.get(c.src, { timeout: 20_000 });
          if (!res.ok()) continue;
          const buf = await res.body();
          const hash = createHash('sha1').update(buf).digest('hex');
          if (seen.has(hash)) continue;
          seen.add(hash);
          const name = `site-${String(found.length + 1).padStart(2, '0')}`;
          const saved = await saveImage(buf, imgDir, name);
          if (saved) found.push({ file: `/img/${name}.webp`, src: c.src, page: pages[p], ...saved, alt: c.alt.slice(0, 120), kind: 'photo' });
        } catch { /* skip broken image */ }
      }
    }
  } finally {
    await browser.close();
  }
  const manifest: ImageManifest = { fetchedAt: new Date().toISOString(), site: url, accent, images: found };
  writeFileSync(join(siteDir, 'images.json'), JSON.stringify(manifest, null, 2));
  mkdirSync(join(siteDir, 'check'), { recursive: true });
  await contactSheet(imgDir, found, join(siteDir, 'check', 'images-sheet.jpg'));
  return manifest;
}

/** Import local image files (e.g. downloaded AI images) into public/img as <prefix>-NN.webp. */
export async function importDir(slug: string, dir: string, prefix: string): Promise<FoundImage[]> {
  const imgDir = join(ROOT, 'sites', slug, 'public', 'img');
  const out: FoundImage[] = [];
  for (const f of readdirSync(dir).filter((x) => /\.(jpe?g|png|webp|avif)$/i.test(x)).sort()) {
    const name = `${prefix}-${String(out.length + 1).padStart(2, '0')}`;
    const saved = await saveImage(readFileSync(join(dir, f)), imgDir, name, { minWidth: 300 });
    if (saved) out.push({ file: `/img/${name}.webp`, src: f, page: 'import', ...saved, alt: '', kind: 'photo' });
  }
  return out;
}

function pickAccent(theme: string, colors: Record<string, number>): string | undefined {
  const toHex = (c: string) => {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
    if (m) return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
    return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : undefined;
  };
  const saturated = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    return max - min > 0.25 && max > 0.25 && min < 0.9;
  };
  const candidates = [toHex(theme), ...Object.entries(colors).sort((a, b) => b[1] - a[1]).map(([c]) => toHex(c))];
  return candidates.find((h): h is string => !!h && saturated(h));
}

if (process.argv[1]?.endsWith('images.ts')) {
  const slug = arg('slug');
  if (!slug) { console.error('--slug angeben'); process.exit(2); }
  const siteDir = join(ROOT, 'sites', slug);
  const imp = arg('import');
  if (imp) {
    const list = await importDir(slug, imp, arg('prefix') ?? 'ai');
    console.log(JSON.stringify({ imported: list }, null, 2));
  } else {
    let url = arg('url');
    if (!url) {
      try { url = getLead(openDb(), slug).website ?? undefined; } catch { /* not in db */ }
    }
    if (!url && existsSync(join(siteDir, 'research-raw.json'))) url = JSON.parse(readFileSync(join(siteDir, 'research-raw.json'), 'utf8')).pages?.[0]?.url;
    if (!url) { console.error('Keine Website bekannt – --url angeben'); process.exit(2); }
    const m = await collectFromWebsite(slug, url, Number(arg('max') ?? 10));
    console.log(JSON.stringify({ found: m.images.length, accent: m.accent ?? null, sheet: `sites/${slug}/check/images-sheet.jpg`, images: m.images.map((i) => `${i.file} ${i.width}×${i.height} ${i.alt}`) }, null, 2));
    if (m.images.length) console.error('Hinweis: Fotos gehören dem Laden – öffentlich nur mit Zustimmung (images.consent), sonst build --local.');
  }
}
