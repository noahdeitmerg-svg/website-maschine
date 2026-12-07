// Step 4 – render sites/<slug>/brief.json with the Astro template into sites/<slug>/dist.
// Usage: node scripts/build-site.ts --slug x   |   --brief path/to/brief.json --out dir
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { ROOT } from './lib/config.ts';
import { needsImageConsent, validateBrief, type Brief } from './lib/brief.ts';
import { arg, escapeHtml } from './lib/util.ts';

export const LOCAL_ONLY_MARKER = '.local-only';

/** local = build for showing in person only (owner photos without consent); deploy refuses such a dist. */
export function buildSite(briefPath: string, outDir?: string, opts: { local?: boolean } = {}): string {
  const brief: Brief = JSON.parse(readFileSync(briefPath, 'utf8'));
  const errs = validateBrief(brief, { publish: !opts.local });
  if (errs.length) throw new Error(`brief.json ungültig: ${errs.join('; ')}`);
  const siteDir = dirname(resolve(briefPath));
  const out = resolve(outDir ?? join(siteDir, 'dist'));
  mkdirSync(join(siteDir, 'public'), { recursive: true });
  rmSync(out, { recursive: true, force: true });

  const r = spawnSync(process.execPath, [join(ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs'), 'build', '--root', join(ROOT, 'templates'), '--silent'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8',
    env: { ...process.env, BRIEF: resolve(briefPath), OUT: out, ASTRO_TELEMETRY_DISABLED: '1' },
  });
  if (r.status !== 0) throw new Error(`Astro-Build fehlgeschlagen:\n${r.stderr || r.stdout}`);

  // self-hosted fonts actually referenced by the generated CSS
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  mkdirSync(join(out, '_fonts'), { recursive: true });
  for (const m of html.matchAll(/\/_fonts\/([\w.-]+\.woff2)/g)) {
    const file = m[1];
    const pkg = findFont(file);
    if (pkg) copyFileSync(pkg, join(out, '_fonts', file));
  }

  // favicon from the initial
  const initial = brief.name.trim().charAt(0).toUpperCase();
  const accent = /--c-accent:([^;]+);/.exec(html)?.[1] ?? '#c8553d';
  writeFileSync(join(out, 'favicon.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${accent}"/><text x="32" y="44" font-family="Georgia,serif" font-size="36" text-anchor="middle" fill="#fff">${escapeHtml(initial)}</text></svg>`);

  // indexing rules: previews are never indexed (rule 4)
  const preview = brief.mode !== 'final';
  writeFileSync(join(out, 'robots.txt'), preview ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n${brief.domain ? `Sitemap: https://${brief.domain}/sitemap.xml\n` : ''}`);
  writeFileSync(join(out, '_headers'), [
    '/*',
    preview ? '  X-Robots-Tag: noindex, nofollow, noarchive' : '',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
    '/_fonts/*', '  Cache-Control: public, max-age=31536000, immutable',
    '/_astro/*', '  Cache-Control: public, max-age=31536000, immutable',
  ].filter(Boolean).join('\n') + '\n');
  if (!preview && brief.domain) {
    const pages = ['', 'cardapio/', 'contato/', 'privacidade/'];
    writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.map((p) => `<url><loc>https://${brief.domain}/${p}</loc></url>`).join('')}</urlset>\n`);
  }
  if (opts.local && needsImageConsent(brief)) {
    writeFileSync(join(out, LOCAL_ONLY_MARKER), 'Owner photos without consent – show in person only, never deploy (rule 4).\n');
  }
  return out;
}

function findFont(file: string): string | undefined {
  // any installed fontsource package (static or variable)
  for (const scope of ['@fontsource-variable', '@fontsource']) {
    const dir = join(ROOT, 'node_modules', scope);
    if (!existsSync(dir)) continue;
    for (const pkg of readdirSync(dir)) {
      const p = join(dir, pkg, 'files', file);
      if (existsSync(p)) return p;
    }
  }
}

if (process.argv[1]?.endsWith('build-site.ts')) {
  const slug = arg('slug');
  const briefPath = arg('brief') ?? (slug ? join(ROOT, 'sites', slug, 'brief.json') : undefined);
  if (!briefPath) { console.error('--slug oder --brief angeben'); process.exit(2); }
  try {
    const local = arg('local') === 'true';
    const out = buildSite(briefPath, arg('out'), { local });
    console.log(`Gebaut: ${out}${existsSync(join(out, LOCAL_ONLY_MARKER)) ? '  (NUR INTERN zeigen – enthält Fotos ohne Zustimmung, wird nicht veröffentlicht)' : ''}`);
  } catch (e) { console.error((e as Error).message); process.exit(1); }
}
