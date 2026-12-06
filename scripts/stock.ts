// Free-licence stock photos (Pexels, Pixabay) as fallback when there are no own photos and no AI credits.
// Both licences allow commercial use without payment; we self-host the files and credit the authors in the footer.
// Never pick photos that show a recognisable brand/logo or pretend to be the business's own dishes/rooms – they are
// labelled "illustrative" on the site.
// Usage: npm run stock -- --slug x --query "moqueca restaurant" [--count 4] [--orientation portrait|landscape]
import { join } from 'node:path';
import { config, ROOT } from './lib/config.ts';
import { arg } from './lib/util.ts';
import { saveImage } from './images.ts';

export type StockHit = { provider: 'Pexels' | 'Pixabay'; download: string; page: string; author: string; width: number; height: number; alt: string };

export function parsePexels(json: any): StockHit[] {
  return (json?.photos ?? []).map((p: any) => ({
    provider: 'Pexels', download: p.src?.large2x ?? p.src?.original, page: p.url, author: p.photographer ?? 'Pexels',
    width: p.width, height: p.height, alt: p.alt ?? '',
  }));
}

export function parsePixabay(json: any): StockHit[] {
  return (json?.hits ?? []).map((h: any) => ({
    provider: 'Pixabay', download: h.largeImageURL, page: h.pageURL, author: h.user ?? 'Pixabay',
    width: h.imageWidth, height: h.imageHeight, alt: h.tags ?? '',
  }));
}

export async function searchStock(query: string, opts: { count: number; orientation?: 'portrait' | 'landscape'; lang?: string }, f: typeof fetch = fetch): Promise<StockHit[]> {
  const hits: StockHit[] = [];
  if (config.stock.pexels) {
    const u = new URL('https://api.pexels.com/v1/search');
    u.search = new URLSearchParams({ query, per_page: String(opts.count * 3), ...(opts.orientation ? { orientation: opts.orientation } : {}), ...(opts.lang ? { locale: opts.lang } : {}) }).toString();
    const r = await f(u, { headers: { Authorization: config.stock.pexels } });
    if (r.ok) hits.push(...parsePexels(await r.json()));
    else console.error(`Pexels ${r.status}`);
  }
  if (hits.length < opts.count && config.stock.pixabay) {
    const u = new URL('https://pixabay.com/api/');
    u.search = new URLSearchParams({ key: config.stock.pixabay, q: query, image_type: 'photo', safesearch: 'true', per_page: String(Math.max(3, opts.count * 3)),
      ...(opts.orientation === 'portrait' ? { orientation: 'vertical' } : opts.orientation === 'landscape' ? { orientation: 'horizontal' } : {}) }).toString();
    const r = await f(u);
    if (r.ok) hits.push(...parsePixabay(await r.json()));
    else console.error(`Pixabay ${r.status}`);
  }
  return hits.filter((h) => h.download && h.width >= 1000);
}

if (process.argv[1]?.endsWith('stock.ts')) {
  const slug = arg('slug');
  const query = arg('query');
  if (!slug || !query) { console.error('--slug und --query angeben'); process.exit(2); }
  if (!config.stock.pexels && !config.stock.pixabay) { console.error('PEXELS_API_KEY oder PIXABAY_API_KEY in .env eintragen (kostenlos)'); process.exit(2); }
  const count = Number(arg('count') ?? 4);
  const hits = await searchStock(query, { count, orientation: arg('orientation') as 'portrait' | 'landscape' | undefined });
  const imgDir = join(ROOT, 'sites', slug, 'public', 'img');
  const saved: { file: string; author: string; url: string; provider: StockHit['provider']; alt: string }[] = [];
  for (const h of hits) {
    if (saved.length >= count) break;
    const r = await fetch(h.download);
    if (!r.ok) continue;
    const name = `stock-${String(saved.length + 1).padStart(2, '0')}`;
    if (await saveImage(Buffer.from(await r.arrayBuffer()), imgDir, name)) saved.push({ file: `/img/${name}.webp`, author: h.author, url: h.page, provider: h.provider, alt: h.alt });
  }
  console.log(JSON.stringify({ found: hits.length, saved, hint: 'brief.images: source "stock", credits = saved (ohne alt); Bilder ansehen und unpassende entfernen' }, null, 2));
}
