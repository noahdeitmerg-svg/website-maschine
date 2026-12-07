import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function str(name: string, def = ''): string {
  return (process.env[name] ?? def).replace(/\s+#.*$/, '').trim();
}
function num(name: string, def: number): number {
  const v = Number(str(name, String(def)));
  return Number.isFinite(v) ? v : def;
}

export const config = {
  owner: str('OWNER', 'noah'),
  market: str('MARKET', 'BR') as 'BR' | 'US' | 'DE',
  placesKey: str('GOOGLE_PLACES_API_KEY'),
  stock: { pexels: str('PEXELS_API_KEY'), pixabay: str('PIXABAY_API_KEY') },
  caps: {
    places: num('PLACES_MAX_CALLS_PER_DAY', 200),
    leads: num('MAX_LEADS_PER_DAY', 30),
    previews: num('MAX_PREVIEWS_PER_DAY', 10),
    mails: num('MAX_MAILS_PER_DAY', 20),
  },
  search: {
    lat: num('SEARCH_CENTER_LAT', -8.119),
    lng: num('SEARCH_CENTER_LNG', -34.903),
    radius: num('SEARCH_RADIUS_M', 2500),
    categories: str('SEARCH_CATEGORIES', 'restaurant,cafe').split(',').map((s) => s.trim()).filter(Boolean),
  },
  minScore: num('MIN_SCORE', 60),
  cloudflare: { accountId: str('CLOUDFLARE_ACCOUNT_ID'), token: str('CLOUDFLARE_API_TOKEN') },
  mail: {
    provider: str('MAIL_PROVIDER', 'graph') as 'graph' | 'gmail',
    fromName: str('MAIL_FROM_NAME'),
    fromAddress: str('MAIL_FROM_ADDRESS'),
    sendMode: str('SEND_MODE', 'draft') as 'draft' | 'auto',
    ms: { tenant: str('MS_TENANT_ID'), clientId: str('MS_CLIENT_ID'), secret: str('MS_CLIENT_SECRET') },
    gmail: { clientId: str('GMAIL_CLIENT_ID'), secret: str('GMAIL_CLIENT_SECRET'), refreshToken: str('GMAIL_REFRESH_TOKEN') },
    followUpDays: num('FOLLOWUP_AFTER_DAYS', 4),
    phase1Until: str('PHASE1_UNTIL', '2099-01-01'),
  },
  stripe: {
    secret: str('STRIPE_SECRET_KEY'),
    links: { basis: str('STRIPE_LINK_BASIC'), plus: str('STRIPE_LINK_PLUS'), pro: str('STRIPE_LINK_PRO') },
  },
  prices: {
    currency: str('PRICE_CURRENCY', 'BRL'),
    basis: num('PRICE_BASIC', 497),
    plus: num('PRICE_PLUS', 1497),
    pro: num('PRICE_PRO', 2497),
    hosting: num('PRICE_HOSTING_MONTHLY', 49),
  },
  budget: {
    totalEur: num('BUDGET_TOTAL_EUR', 300),
    shareDE: num('BUDGET_SHARE_DE', 0.5),   // rest goes to BR
    eurToBrl: num('EUR_TO_BRL', 6.2),
    letterCostEur: num('LETTER_COST_EUR', 1.2), // print + postage per letter
    minSamplesPerVariant: num('PRICE_TEST_MIN_SAMPLES', 15),
  },
  formUrl: str('CUSTOMER_FORM_URL'),
  business: {
    name: str('BUSINESS_NAME'),
    address: str('BUSINESS_ADDRESS'),
    website: str('BUSINESS_WEBSITE'),
    taxId: str('BUSINESS_TAX_ID'),
  },
  previewTtlDays: num('PREVIEW_TTL_DAYS', 30),
  placesCacheDays: num('PLACES_CACHE_DAYS', 30),
};

export function requireEnv(...names: string[]): void {
  const missing = names.filter((n) => !str(n));
  if (missing.length) {
    console.error(`Fehlt in .env: ${missing.join(', ')}`);
    process.exit(2);
  }
}
