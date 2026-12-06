// Step 3 – analyse leads: website check, Lighthouse, screenshots, review signals, contact email, score.
// Usage: node scripts/analyse.ts [--slug x] [--limit 10] [--no-lighthouse]
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { config, ROOT } from './lib/config.ts';
import { openDb, getLead, setStatus, type Lead } from './lib/db.ts';
import { inspectSite, runLighthouse } from './lib/inspect.ts';
import { scoreSite, reviewIssues, type Signals } from './lib/score.ts';
import { arg, pickEmail, websiteKind } from './lib/util.ts';

/** Fetch up to 5 review texts via Places API (New) place details. Texts are used in memory only, never stored. */
async function fetchReviewTexts(placeId: string): Promise<string[]> {
  if (!config.placesKey || placeId.startsWith('TEST_')) return [];
  const { useQuota } = await import('./lib/db.ts');
  useQuota(openDb(), 'places_call', config.caps.places);
  const res = await fetch(`https://places.googleapis.com/v1/places/${placeId}`, {
    headers: { 'X-Goog-Api-Key': config.placesKey, 'X-Goog-FieldMask': 'reviews' },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { reviews?: { text?: { text: string } }[] };
  return (data.reviews ?? []).map((r) => r.text?.text ?? '').filter(Boolean);
}

export async function analyseLead(lead: Lead, opts: { lighthouse: boolean }) {
  const db = openDb();
  const dir = join(ROOT, 'sites', lead.slug, 'analysis');
  mkdirSync(dir, { recursive: true });
  const kind = (lead.website_kind as Signals['websiteKind']) ?? websiteKind(lead.website);
  const signals: Signals = { websiteKind: kind };
  let email: string | undefined;
  let emailSource: string | undefined;
  let socials: string[] = [];
  let shots: { mobile?: string; desktop?: string } = {};

  if (kind === 'own' && lead.website) {
    const ins = await inspectSite(lead.website, dir);
    Object.assign(signals, ins.signals);
    shots = ins.screenshots;
    socials = ins.socials;
    email = pickEmail(ins.emails, ins.finalUrl ?? lead.website);
    emailSource = email ? ins.emailSources[email] : undefined;
    if (opts.lighthouse && ins.signals.reachable) {
      const lh = await runLighthouse(ins.finalUrl ?? lead.website);
      signals.perf = lh.perf;
      signals.seo = lh.seo;
    }
    // raw material for the research step (own site content only)
    writeFileSync(join(ROOT, 'sites', lead.slug, 'research-raw.json'), JSON.stringify({
      fetchedAt: new Date().toISOString(), socials,
      pages: ins.pages.map((p) => ({ url: p.url, title: p.title, text: p.text })),
    }, null, 2));
  }
  signals.reviewIssues = reviewIssues(await fetchReviewTexts(lead.place_id));

  const { score, findings } = scoreSite(signals);
  db.prepare(`INSERT INTO analyses (lead_id, score, has_website, https, lighthouse_perf, lighthouse_seo, mobile_ok,
      has_imprint, has_menu_or_services, has_contact, review_issues, findings, screenshot_mobile, screenshot_desktop)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    lead.id, score, kind === 'own' ? 1 : 0, b(signals.https), signals.perf ?? null, signals.seo ?? null,
    signals.viewport === undefined ? null : b(signals.viewport && !signals.mobileOverflow),
    b(signals.hasPrivacyOrImprint), b(signals.hasMenuOrServices), b(signals.hasContact),
    JSON.stringify(signals.reviewIssues), JSON.stringify(findings), shots.mobile ?? null, shots.desktop ?? null);

  if (email && !lead.contact_email) {
    db.prepare('UPDATE leads SET contact_email = ?, email_source = ? WHERE id = ?').run(email, emailSource ?? lead.website, lead.id);
  }
  setStatus(db, lead.id, score >= config.minScore ? 'analysiert' : 'verworfen');
  return { score, findings, email, signals };
}

const b = (v: boolean | undefined) => (v === undefined ? null : v ? 1 : 0);

async function main() {
  const db = openDb();
  const slug = arg('slug');
  const limit = Number(arg('limit', '10'));
  const lighthouse = arg('no-lighthouse') !== 'true';
  const leads = slug
    ? [getLead(db, slug)]
    : (db.prepare("SELECT * FROM leads WHERE status = 'gefunden' AND owner = ? ORDER BY id LIMIT ?").all(config.owner, limit) as Lead[]);
  for (const lead of leads) {
    try {
      const r = await analyseLead(lead, { lighthouse });
      console.log(`${lead.slug}: Score ${r.score} ${r.score >= config.minScore ? '✓' : '✗ verworfen'} | Mail: ${r.email ?? '—'} | ${r.findings.slice(0, 2).map((f) => f.key).join(', ')}`);
    } catch (e) {
      console.error(`${lead.slug}: Fehler – ${(e as Error).message}`);
    }
  }
  if (!leads.length) console.log('Keine neuen Leads zum Analysieren.');
}

if (process.argv[1]?.endsWith("analyse.ts")) main();
