// Step 2 – find leads via Google Places API (New). No scraping.
// Usage: node scripts/places.ts [--category restaurant] [--max 20] [--fixture file.json] [--dry]
import { readFileSync } from 'node:fs';
import { config, requireEnv } from './lib/config.ts';
import { openDb, useQuota, usedToday, QuotaError } from './lib/db.ts';
import { claim, claimedBy } from './lib/shared.ts';
import { arg, slugify, websiteKind } from './lib/util.ts';
import { detectLocale } from './lib/locale.ts';
import type { DatabaseSync } from 'node:sqlite';

const FIELDS = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.nationalPhoneNumber',
  'places.websiteUri', 'places.rating', 'places.userRatingCount', 'places.primaryType',
  'places.googleMapsUri', 'places.businessStatus',
].join(',');

export type Place = {
  id: string; displayName?: { text: string }; formattedAddress?: string; nationalPhoneNumber?: string;
  websiteUri?: string; rating?: number; userRatingCount?: number; primaryType?: string;
  googleMapsUri?: string; businessStatus?: string;
};

export async function searchNearby(category: string): Promise<Place[]> {
  const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': config.placesKey, 'X-Goog-FieldMask': FIELDS },
    body: JSON.stringify({
      includedTypes: [category],
      maxResultCount: 20,
      rankPreference: 'POPULARITY',
      languageCode: config.market === 'BR' ? 'pt-BR' : config.market === 'DE' ? 'de' : 'en',
      locationRestriction: { circle: { center: { latitude: config.search.lat, longitude: config.search.lng }, radius: config.search.radius } },
    }),
  });
  if (!res.ok) throw new Error(`Places API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return ((await res.json()) as { places?: Place[] }).places ?? [];
}

/** City search for the dashboard ("Cafés in Siegen"). PLACES_FIXTURE=<file> replaces the API call in tests. */
export async function searchText(query: string, includedType?: string): Promise<Place[]> {
  if (process.env.PLACES_FIXTURE) return (JSON.parse(readFileSync(process.env.PLACES_FIXTURE, 'utf8')) as { places: Place[] }).places;
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': config.placesKey, 'X-Goog-FieldMask': FIELDS },
    body: JSON.stringify({ textQuery: query, pageSize: 20, ...(includedType ? { includedType } : {}) }),
  });
  if (!res.ok) throw new Error(`Places API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return ((await res.json()) as { places?: Place[] }).places ?? [];
}

/** Store places as leads (own territory only, daily lead cap). Returns the lead ids of this batch, including ones we already had. */
export function storePlaces(db: DatabaseSync, places: (Place & { _cat?: string })[], opts: { max: number; dry?: boolean; marketFromAddress?: boolean }): { added: number; skipped: number; leadIds: number[] } {
  const insert = db.prepare(`INSERT INTO leads (place_id, slug, owner, market, category, name, address, phone, website,
      website_kind, maps_url, rating, rating_count, places_fetched_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now')) ON CONFLICT(place_id) DO NOTHING`);
  const room = Math.max(0, config.caps.leads - usedToday(db, 'lead'));
  let added = 0, skipped = 0;
  const leadIds: number[] = [];
  const seen = new Set<string>();
  for (const p of [...places].sort((a, b) => priority(a) - priority(b))) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') { skipped++; continue; }
    const other = claimedBy(p.id);
    if (other && other !== config.owner) { skipped++; continue; }
    const have = db.prepare('SELECT id, owner FROM leads WHERE place_id = ?').get(p.id) as { id: number; owner: string } | undefined;
    if (have) { if (have.owner === config.owner) leadIds.push(have.id); skipped++; continue; }
    if (added >= Math.min(opts.max, room)) continue;
    const name = p.displayName?.text ?? 'Sem nome';
    let slug = slugify(name);
    if (db.prepare('SELECT 1 FROM leads WHERE slug = ?').get(slug)) slug = `${slug}-${p.id.slice(-5).toLowerCase()}`;
    if (opts.dry) { console.log(`[dry] ${name} | ${websiteKind(p.websiteUri)} | ${p.websiteUri ?? '-'}`); added++; continue; }
    const market = opts.marketFromAddress ? detectLocale({ address: p.formattedAddress, phone: p.nationalPhoneNumber, website: websiteKind(p.websiteUri) === 'own' ? p.websiteUri : null, fallback: config.market }).market : config.market;
    const r = insert.run(p.id, slug, config.owner, market, p.primaryType ?? p._cat ?? null, name, p.formattedAddress ?? null,
      p.nationalPhoneNumber ?? null, p.websiteUri ?? null, websiteKind(p.websiteUri), p.googleMapsUri ?? null,
      p.rating ?? null, p.userRatingCount ?? null);
    leadIds.push(Number(r.lastInsertRowid));
    claim(p.id, config.owner);
    useQuota(db, 'lead', Number.MAX_SAFE_INTEGER);
    added++;
  }
  return { added, skipped, leadIds };
}

/** Lower = contact first. No website > social-only > own site. Ratings only a weak extra signal. */
export function priority(p: Place): number {
  const kind = websiteKind(p.websiteUri);
  let s = kind === 'none' ? 0 : kind === 'social' ? 10 : 30;
  if ((p.userRatingCount ?? 0) < 20) s += 15; // too small / maybe inactive
  if ((p.rating ?? 5) < 3.5) s += 5;
  return s;
}

async function main() {
  const db = openDb();
  const fixture = arg('fixture');
  const dry = arg('dry') === 'true';
  const max = Number(arg('max', String(config.caps.leads)));
  const categories = arg('category')?.split(',') ?? config.search.categories;
  if (!fixture) requireEnv('GOOGLE_PLACES_API_KEY');

  const all: (Place & { _cat: string })[] = [];
  for (const cat of categories) {
    let places: Place[];
    if (fixture) {
      places = (JSON.parse(readFileSync(fixture, 'utf8')) as { places: Place[] }).places;
    } else {
      try { useQuota(db, 'places_call', config.caps.places); } catch (e) {
        if (e instanceof QuotaError) { console.log(e.message); break; } throw e;
      }
      places = await searchNearby(cat);
    }
    all.push(...places.map((p) => ({ ...p, _cat: cat })));
  }

  const { added, skipped } = storePlaces(db, all, { max, dry });
  console.log(`Neue Leads: ${added}, übersprungen: ${skipped}, API-Abrufe heute: ${usedToday(db, 'places_call')}/${config.caps.places}`);
}

if (import.meta.main ?? process.argv[1]?.endsWith('places.ts')) main().catch((e) => { console.error(e.message); process.exit(1); });
