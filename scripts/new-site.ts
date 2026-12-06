// One-shot: create a lead for a business you picked yourself and draft its site.
// Used by the `website-fuer-laden` skill.
// Usage: node scripts/new-site.ts --name "Bistrô X" --city "Recife" [--website https://...] [--category restaurant] [--phone ".."] [--address ".."]
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { config, ROOT } from './lib/config.ts';
import { openDb, getLead, useQuota } from './lib/db.ts';
import { claim, claimedBy } from './lib/shared.ts';
import { arg, slugify, websiteKind } from './lib/util.ts';
import { detectLocale } from './lib/locale.ts';
import { collectFromWebsite } from './images.ts';
import { analyseLead } from './analyse.ts';
import { draftBrief } from './brief.ts';
import { writeFileSync, mkdirSync } from 'node:fs';

type Found = { country?: string | null; id: string; name: string; address?: string; phone?: string; website?: string; type?: string; maps?: string };

/** Places Text Search – exact business lookup (only if a key is configured). */
async function findPlace(q: string): Promise<Found | undefined> {
  if (!config.placesKey) return;
  useQuota(openDb(), 'places_call', config.caps.places);
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', 'X-Goog-Api-Key': config.placesKey,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.websiteUri,places.primaryType,places.googleMapsUri,places.addressComponents',
    },
    body: JSON.stringify({ textQuery: q, pageSize: 1, languageCode: config.market === 'BR' ? 'pt-BR' : 'en' }),
  });
  if (!res.ok) throw new Error(`Places ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const p = ((await res.json()) as { places?: any[] }).places?.[0];
  return p && { country: (p.addressComponents as { types: string[]; shortText: string }[] | undefined)?.find((c) => c.types.includes('country'))?.shortText ?? null, id: p.id, name: p.displayName?.text, address: p.formattedAddress, phone: p.nationalPhoneNumber, website: p.websiteUri, type: p.primaryType, maps: p.googleMapsUri };
}

async function main() {
  const name = arg('name');
  if (!name) { console.error('--name angeben'); process.exit(2); }
  const city = arg('city', '');
  const db = openDb();
  const found = await findPlace(`${name} ${city}`.trim()).catch((e) => { console.error(`Places: ${e.message}`); return undefined; });
  const website = arg('website') ?? found?.website;
  const placeId = found?.id ?? `manual:${slugify(`${name}-${city}`)}`;
  const other = claimedBy(placeId);
  if (other && other !== config.owner) { console.error(`Dieser Betrieb gehört zu ${other} – nicht anfassen.`); process.exit(3); }

  const loc = detectLocale({ country: arg('country'), placesCountry: found?.country, address: arg('address') ?? found?.address, city,
    phone: arg('phone') ?? found?.phone, website, fallback: config.market });
  let slug = slugify(found?.name ?? name);
  const existing = db.prepare('SELECT slug FROM leads WHERE place_id = ?').get(placeId) as { slug: string } | undefined;
  if (existing) slug = existing.slug;
  else {
    if (db.prepare('SELECT 1 FROM leads WHERE slug = ?').get(slug)) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    db.prepare(`INSERT INTO leads (place_id, slug, owner, market, category, name, address, phone, website, website_kind, maps_url, places_fetched_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${found ? "datetime('now')" : 'NULL'})`).run(
      placeId, slug, config.owner, loc.market, arg('category') ?? found?.type ?? 'restaurant', found?.name ?? name,
      arg('address') ?? found?.address ?? (city || null), arg('phone') ?? found?.phone ?? null, website ?? null, websiteKind(website), found?.maps ?? null);
    claim(placeId, config.owner);
  }
  const lead = getLead(db, slug);
  const result: Record<string, unknown> = { slug, locale: { country: loc.country, market: lead.market, lang: loc.lang, reason: loc.reason }, placesMatch: found ? `${found.name} – ${found.address}` : null, website: website ?? null, websiteKind: websiteKind(website) };
  if (website && websiteKind(website) === 'own') {
    try {
      const a = await analyseLead(lead, { lighthouse: false });
      result.score = a.score;
      result.findings = a.findings.slice(0, 4).map((f) => f.de);
      result.email = a.email ?? null;
    } catch (e) { result.analyseError = (e as Error).message; }
  }
  const briefPath = join(ROOT, 'sites', slug, 'brief.json');
  if (!existsSync(briefPath) || arg('force') === 'true') {
    mkdirSync(join(ROOT, 'sites', slug), { recursive: true });
    writeFileSync(briefPath, JSON.stringify(draftBrief(getLead(db, slug)), null, 2));
  }
  result.brief = briefPath;
  if (website && websiteKind(website) === 'own' && arg('images') !== 'false') {
    try {
      const m = await collectFromWebsite(slug, website, 10);
      result.images = { found: m.images.length, accent: m.accent ?? null, sheet: join(ROOT, 'sites', slug, 'check', 'images-sheet.jpg'), files: m.images.map((i) => `${i.file} ${i.width}×${i.height}${i.alt ? ' ' + i.alt : ''}`) };
    } catch (e) { result.images = { error: (e as Error).message }; }
  }
  result.researchRaw = existsSync(join(ROOT, 'sites', slug, 'research-raw.json')) ? join(ROOT, 'sites', slug, 'research-raw.json') : null;
  console.log(JSON.stringify(result, null, 2));
}

main().catch((e) => { console.error(e.message); process.exit(1); });
