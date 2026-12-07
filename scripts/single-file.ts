// Pack a built site (dist/) into ONE html file that works offline on a phone:
// all images/fonts as data URIs, all pages in one file, internal links switch pages via the #hash.
// Usage: node scripts/single-file.ts --slug x   -> sites/<slug>/<slug>-vorschau.html
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { ROOT } from './lib/config.ts';
import { arg } from './lib/util.ts';

const mime: Record<string, string> = { '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };

export function packSingleFile(dist: string): string {
  const uri = (p: string) => {
    const f = join(dist, p.replace(/^\//, ''));
    return existsSync(f) ? `data:${mime[extname(f)] ?? 'application/octet-stream'};base64,${readFileSync(f).toString('base64')}` : p;
  };
  // every /img/…, /_fonts/…, /favicon… reference, wherever it appears (src, srcset, url(), style)
  const inline = (s: string) => s.replace(/\/(?:img|_fonts)\/[\w.-]+\.(?:webp|woff2|png|jpg|svg)|\/favicon\.svg/g, (m) => uri(m));
  const pages = [['/', 'index.html'], ['/cardapio/', 'cardapio/index.html'], ['/contato/', 'contato/index.html'], ['/privacidade/', 'privacidade/index.html']]
    .filter(([, f]) => existsSync(join(dist, f))).map(([route, f]) => [route, readFileSync(join(dist, f), 'utf8')] as const);
  const routes = pages.map(([r]) => r);
  const head = pages[0][1];
  const styles = [...new Set(pages.flatMap(([, h]) => [...h.matchAll(/<style[^>]*>[\s\S]*?<\/style>/g)].map((m) => m[0])))].join('\n');
  const title = /<title>([\s\S]*?)<\/title>/.exec(head)?.[1] ?? '';
  const htmlAttrs = /<html([^>]*)>/.exec(head)?.[1] ?? ' lang="de"';
  const bodyOf = (h: string) => /<body[^>]*>([\s\S]*)<\/body>/.exec(h)?.[1] ?? '';
  const fix = (h: string) => h.replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/href="(\/(?:cardapio\/|contato\/|privacidade\/)?)(#[^"]*)?"/g, (_m, p: string, hash?: string) => `href="#${p}" data-page="${p}"${hash ? ` data-anchor="${hash}"` : ''}`)
    .replace(/(?:action|href)="\/[^"#]*"/g, (m) => (routes.some((r) => m.includes(`"${r}"`)) ? m : m));
  const sections = pages.map(([r, h]) => `<div class="__page" data-route="${r}" hidden>${fix(bodyOf(h))}</div>`).join('\n');
  const js = `(function(){var R=${JSON.stringify(routes)};function go(){var h=(location.hash||'#/').slice(1).split('#')[0];if(h.charAt(0)!=='/'){var t=h&&document.getElementById(h);if(t)t.scrollIntoView();return}if(R.indexOf(h)<0)h='/';document.querySelectorAll('.__page').forEach(function(p){p.hidden=p.dataset.route!==h});window.scrollTo(0,0)}
window.addEventListener('hashchange',go);go();
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[data-anchor]');if(!a)return;var t=document.querySelector('.__page:not([hidden]) '+a.dataset.anchor);if(t){e.preventDefault();t.scrollIntoView({behavior:'smooth'})}});})();`;
  const noLazy = (s: string) => s.replace(/ loading="lazy"/g, '').replace(/ decoding="async"/g, '').replace(/ fetchpriority="[a-z]+"/g, '');
  return noLazy(inline(`<!doctype html><html${htmlAttrs}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>${styles}</head><body>${sections}<script>${js}</script></body></html>`));
}

if (process.argv[1]?.endsWith('single-file.ts')) {
  const slug = arg('slug');
  if (!slug) { console.error('--slug fehlt'); process.exit(2); }
  const out = join(ROOT, 'sites', slug, `${slug}-vorschau.html`);
  const html = packSingleFile(join(ROOT, 'sites', slug, 'dist'));
  writeFileSync(out, html);
  console.log(`${out} (${(html.length / 1e6).toFixed(1)} MB)`);
}
