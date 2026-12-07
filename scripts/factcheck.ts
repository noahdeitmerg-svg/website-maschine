// Fact check: every fact in brief.json must appear in the business's own website text (research-raw.json)
// or carry a human source ("Noah <date>", "customer form <date>"). Own copy is exempt from this check.
// Usage: node scripts/factcheck.ts --slug x   (exit code 1 on mismatch)
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/config.ts';
import type { Brief } from './lib/brief.ts';
import { arg } from './lib/util.ts';

const norm = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
const digits = (s: string) => s.replace(/\D/g, '');

export function factcheck(brief: Brief, rawText: string): string[] {
  const text = norm(rawText);
  const d = digits(rawText);
  const bad: string[] = [];
  const human = (k: string) => /^(noah|customer|kunde|cliente)/i.test(brief.sources[k] ?? '');
  const has = (s: string) => text.includes(norm(s));
  const miss = (what: string, val: string) => bad.push(`${what}: "${val}" steht nicht auf der Website des Ladens`);

  if (brief.phone && !human('phone')) {
    const p = digits(brief.phone).replace(/^(49|55)/, '').replace(/^0/, '');
    if (!d.includes(p)) miss('Telefon', brief.phone);
  }
  if (brief.email && !human('email') && !has(brief.email)) miss('E-Mail', brief.email);
  if (brief.address && !human('address')) {
    const street = /^[^,(]+/.exec(brief.address)![0].trim().replace(/\bstr\./i, 'str');
    if (!has(street) && !has(street.replace(/str$/i, 'straße')) && !has(street.replace(/str\b/i, 'straße'))) miss('Adresse', street);
  }
  for (const p of brief.places ?? []) if (!human('places')) { const st = /^[^,]+/.exec(p.address)![0].trim(); if (!has(st) && !has(st.replace(/str\./i, 'str'))) miss('Standort', p.address); }
  if (!human('hours')) for (const h of [...(brief.hours ?? []), ...(brief.places ?? []).flatMap((p) => p.hours)]) {
    // every time number (e.g. 15 and 18 in "15–18 Uhr") must be present near the shop's text
    for (const n of h.time.match(/\d{1,2}(?::\d{2})?/g) ?? []) if (!new RegExp(String.raw`\b${n.replace(':', '[:.]')}\b`).test(text)) miss('Öffnungszeit', `${h.days} ${h.time}`);
  }
  if (!human('menu')) for (const sec of brief.menu ?? []) for (const it of sec.items) {
    const core = it.name.replace(/^(RARE|SEASONAL|COMMON|NEUER?|NEUESTER?)\s+/i, '').replace(/-/g, ' ');
    if (!has(core) && !has(it.name)) miss('Produkt', it.name);
    const pr = it.price?.replace(/^ab\s+/i, '');
    if (pr && !text.includes(norm(pr).replace(/\s/g, ' ')) && !text.includes(norm(pr).replace(/\s/g, ''))) miss('Preis', `${it.name} ${it.price}`);
  }
  for (const [k, u] of Object.entries(brief.socials ?? {})) if (u && !text.includes(norm(u).replace(/^https?:\/\/(www\.)?/, '')) && !(JSON.stringify(brief.sources).includes('http'))) miss('Social', `${k} ${u}`);
  return bad;
}

if (process.argv[1]?.endsWith('factcheck.ts')) {
  const slug = arg('slug');
  if (!slug) { console.error('--slug fehlt'); process.exit(2); }
  const dir = join(ROOT, 'sites', slug);
  const brief: Brief = JSON.parse(readFileSync(join(dir, 'brief.json'), 'utf8'));
  const rawFile = join(dir, 'research-raw.json');
  if (!existsSync(rawFile)) { console.error('research-raw.json fehlt – Fakten nicht prüfbar'); process.exit(1); }
  const raw = JSON.parse(readFileSync(rawFile, 'utf8')) as { pages: { text: string }[] };
  const bad = factcheck(brief, raw.pages.map((p) => p.text).join('\n'));
  if (bad.length) { console.log(`✗ ${bad.length} Fakten nicht belegt:\n- ${bad.join('\n- ')}`); process.exit(1); }
  console.log('✓ Alle Fakten (Telefon, Mail, Adresse, Zeiten, Produkte, Preise) stehen auf der Website des Ladens.');
}
