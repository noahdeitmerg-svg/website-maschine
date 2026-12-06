// Market + site language from the business's location (not from .env MARKET).
// Order of evidence: explicit --country, Google Places country, address text, phone prefix, website TLD, <html lang>.
import type { Lang } from './brief.ts';

export type Market = 'BR' | 'US' | 'DE' | string; // DE = German-speaking, letters only; other codes: letters only, EN copy
export type Locale = { country: string | null; market: Market; lang: Lang; reason: string };

const DACH = ['DE', 'AT', 'CH', 'LI', 'LU'];
const NAMES: [RegExp, string][] = [
  [/\b(brasil|brazil)\b|\b[A-Z]{2},?\s*\d{5}-\d{3}\b|\s[–-]\s(PE|SP|RJ|BA|CE|MG|RS|PR|SC|GO|DF|PB|RN|AL|SE|PA|AM|ES|MA|PI|MT|MS|TO|RO|AC|AP|RR)\b/i, 'BR'],
  [/\b(deutschland|germany)\b/i, 'DE'], [/\b(österreich|austria)\b/i, 'AT'], [/\b(schweiz|suisse|switzerland)\b/i, 'CH'],
  [/\b(usa|united states)\b|\b[A-Z]{2} \d{5}(-\d{4})?$/, 'US'], [/\bportugal\b/i, 'PT'], [/\b(españa|spain)\b/i, 'ES'],
];
const PHONE: [RegExp, string][] = [[/^\+?55/, 'BR'], [/^\+?49/, 'DE'], [/^\+?43/, 'AT'], [/^\+?41/, 'CH'], [/^\+1/, 'US'], [/^\+?351/, 'PT']];
const TLD: Record<string, string> = { br: 'BR', de: 'DE', at: 'AT', ch: 'CH', pt: 'PT', es: 'ES', us: 'US' };

export function countryToMarket(country: string | null): { market: Market; lang: Lang } {
  if (country === 'BR') return { market: 'BR', lang: 'pt-BR' };
  if (country === 'US') return { market: 'US', lang: 'en' };
  if (country && DACH.includes(country)) return { market: 'DE', lang: 'de' };
  if (country === 'PT') return { market: 'PT', lang: 'pt-BR' };
  return { market: country ?? 'BR', lang: country ? 'en' : 'pt-BR' };
}

export function detectLocale(e: { country?: string | null; placesCountry?: string | null; address?: string | null; city?: string | null; phone?: string | null; website?: string | null; htmlLang?: string | null; fallback?: string }): Locale {
  const pick = (country: string, reason: string): Locale => ({ country, ...countryToMarket(country), reason });
  if (e.country) return pick(e.country.toUpperCase(), '--country');
  if (e.placesCountry) return pick(e.placesCountry.toUpperCase(), 'Google Places');
  const text = `${e.address ?? ''} ${e.city ?? ''}`.trim();
  for (const [re, c] of NAMES) if (text && re.test(text)) return pick(c, 'Adresse/Stadt');
  const ph = (e.phone ?? '').replace(/[^\d+]/g, '');
  if (ph.startsWith('+') || ph.length > 11) for (const [re, c] of PHONE) if (re.test(ph)) return pick(c, 'Telefonvorwahl');
  const tld = e.website ? /\.([a-z]{2})(?:[:/]|$)/i.exec(new URL(e.website).hostname + '/')?.[1]?.toLowerCase() : undefined;
  if (tld && TLD[tld]) return pick(TLD[tld], 'Website-Endung');
  const hl = e.htmlLang?.toLowerCase() ?? '';
  if (hl.startsWith('pt-br')) return pick('BR', 'Website-Sprache');
  if (hl.startsWith('de')) return pick('DE', 'Website-Sprache');
  const fb = countryToMarket(e.fallback ?? 'BR');
  return { country: null, ...fb, reason: 'keine Hinweise – Standard aus .env (MARKET)' };
}
