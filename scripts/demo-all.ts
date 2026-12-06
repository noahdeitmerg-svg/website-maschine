// Builds + quality-checks every category demo in templates/demo/<category>/ (design regression check).
// Usage: node scripts/demo-all.ts [--only salon]
import { readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/config.ts';
import { buildSite } from './build-site.ts';
import { checkSite } from './check-site.ts';
import { arg } from './lib/util.ts';

const only = arg('only');
let failed = 0;
for (const cat of readdirSync(join(ROOT, 'templates', 'demo'))) {
  if (only && cat !== only) continue;
  const dir = join(ROOT, 'templates', 'demo', cat);
  const dist = buildSite(join(dir, 'brief.json'));
  mkdirSync(join(dir, 'check'), { recursive: true });
  const r = await checkSite(dist, join(dir, 'check'), 90);
  if (!r.ok) failed++;
  console.log(`${r.ok ? '✓' : '✗'} ${cat.padEnd(11)} Tempo ${r.lighthouse.perf} · Barrierefrei ${r.lighthouse.a11y} · Best Practices ${r.lighthouse.bp}${r.brokenLinks.length ? ' · Links kaputt: ' + r.brokenLinks.join(',') : ''}${r.overflow.length ? ' · Überlauf: ' + r.overflow.join(',') : ''}${r.consoleErrors.length ? ' · JS: ' + r.consoleErrors.join(' | ') : ''}`);
}
process.exit(failed ? 1 : 0);
