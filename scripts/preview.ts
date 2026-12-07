// Step 5 – build + quality-check + deploy preview sites for analysed leads.
// Usage: node scripts/preview.ts [--slug x] [--limit 5] [--no-deploy] [--min 90]
import { existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { config, ROOT } from './lib/config.ts';
import { openDb, getLead, setStatus, useQuota, QuotaError, type Lead } from './lib/db.ts';
import { buildSite } from './build-site.ts';
import { checkSite } from './check-site.ts';
import { deployDir } from './lib/cloudflare.ts';
import { arg } from './lib/util.ts';

export async function makePreview(lead: Lead, opts: { deploy: boolean; min: number; fake?: boolean }) {
  const db = openDb();
  const siteDir = join(ROOT, 'sites', lead.slug);
  const briefPath = join(siteDir, 'brief.json');
  if (!existsSync(briefPath)) throw new Error('brief.json fehlt – erst scripts/brief.ts bzw. Skill recherche');
  const dist = buildSite(briefPath);
  const shots = join(siteDir, 'check');
  mkdirSync(shots, { recursive: true });
  const check = await checkSite(dist, shots, opts.min);
  if (!check.ok) return { ok: false as const, check };

  let url: string | null = null;
  let project: string | null = null;
  if (opts.deploy) {
    // random suffix: preview URLs are not guessable and never linked publicly
    project = `v-${lead.slug.slice(0, 40)}-${randomBytes(3).toString('hex')}`.replace(/-+/g, '-');
    url = opts.fake ? `https://${project}.pages.dev` : await deployDir(project, dist);
  }
  const shot = join(siteDir, 'preview-mobile.png');
  copyFileSync(join(shots, 'mobile-top.png'), shot);
  const expires = new Date(Date.now() + config.previewTtlDays * 864e5).toISOString();
  db.prepare('INSERT INTO previews (lead_id, url, project, kind, template, lighthouse_mobile, screenshot, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(lead.id, url, project, 'preview', lead.category, check.lighthouse.perf, shot, expires);
  if (url) setStatus(db, lead.id, 'vorschau_gebaut');
  return { ok: true as const, url, check };
}

async function main() {
  const db = openDb();
  const slug = arg('slug');
  const deploy = arg('no-deploy') !== 'true';
  const min = Number(arg('min', '90'));
  const leads = slug ? [getLead(db, slug)]
    : (db.prepare("SELECT * FROM leads WHERE status = 'analysiert' AND owner = ? ORDER BY id LIMIT ?").all(config.owner, Number(arg('limit', '5'))) as Lead[]);
  for (const lead of leads) {
    try {
      if (deploy) useQuota(db, 'preview', config.caps.previews);
      const r = await makePreview(lead, { deploy, min, fake: arg('fake-deploy') === 'true' });
      if (r.ok) console.log(`${lead.slug}: ✓ Lighthouse ${r.check.lighthouse.perf} ${r.url ?? '(nicht deployt)'}`);
      else console.log(`${lead.slug}: ✗ Qualitäts-Check nicht bestanden: Tempo ${r.check.lighthouse.perf ?? '?'} von 100 (nötig ${min}), kaputte Links ${r.check.brokenLinks.length}, Überbreite ${r.check.overflow.length}, Skript-Fehler ${r.check.consoleErrors.length}`);
    } catch (e) {
      if (e instanceof QuotaError) { console.log(e.message); break; }
      console.error(`${lead.slug}: Fehler – ${(e as Error).message}`);
    }
  }
}

if (process.argv[1]?.endsWith('preview.ts')) main();
