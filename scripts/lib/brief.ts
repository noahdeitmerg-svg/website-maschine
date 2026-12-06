// brief.json = everything the site template needs. Every fact carries a source.
// Written by the `recherche` skill (Claude) or drafted by scripts/brief.ts.
export type Category = 'restaurant' | 'cafe' | 'bakery' | 'bar' | 'salon' | 'workshop' | 'clinic' | 'shop' | 'trades';
export type Lang = 'pt-BR' | 'en' | 'de';

export type Brief = {
  slug: string;
  mode: 'preview' | 'final';
  lang: Lang;
  category: Category;
  name: string;
  tagline: string;                 // our own copy, short
  intro: string;                   // our own copy, 1–2 sentences
  about?: string;                  // our own copy, paragraph
  highlights: { title: string; text: string }[]; // 3 items, our own copy
  address?: string;
  city?: string;
  phone?: string;                  // display format
  whatsapp?: string;               // digits only incl. country code, e.g. 5581999990000
  email?: string;
  hours?: { days: string; time: string }[];
  menu?: { section: string; items: { name: string; desc?: string; price?: string }[] }[];
  menuNote?: string;               // e.g. "Cardápio de exemplo – valores a confirmar"
  faq?: { q: string; a: string }[];       // only real answers (from business or customer)
  steps?: { title: string; text: string }[]; // "how it works" – our own copy, process only (no facts)
  socials?: { instagram?: string; facebook?: string; ifood?: string; tiktok?: string };
  booking?: { kind: 'whatsapp' | 'form' | 'phone' | 'url'; url?: string };
  mapQuery?: string;               // address string for the map facade
  images?: { hero?: string; gallery?: string[]; aiGenerated?: boolean }; // paths in sites/<slug>/public
  legal?: {                        // ONLY customer-confirmed data (final mode)
    legalName?: string; taxId?: string; address?: string; email?: string; responsible?: string; confirmedAt?: string;
  };
  domain?: string;                 // final custom domain
  design?: { layout?: 'editorial' | 'arch' | 'split' | 'bold'; mode?: 'light' | 'dark'; accent?: string }; // overrides of the category theme
  sources: Record<string, string>; // field -> URL or "own copy" / "customer form <date>"
};

export const CATEGORY_MAP: Record<string, Category> = {
  restaurant: 'restaurant', brazilian_restaurant: 'restaurant', seafood_restaurant: 'restaurant', pizza_restaurant: 'restaurant',
  japanese_restaurant: 'restaurant', italian_restaurant: 'restaurant', steak_house: 'restaurant', meal_takeaway: 'restaurant',
  cafe: 'cafe', coffee_shop: 'cafe', tea_house: 'cafe', bakery: 'bakery', bar: 'bar', pub: 'bar', wine_bar: 'bar',
  hair_salon: 'salon', beauty_salon: 'salon', barber_shop: 'salon', nail_salon: 'salon', spa: 'salon',
  car_repair: 'workshop', car_wash: 'workshop', dentist: 'clinic', doctor: 'clinic', physiotherapist: 'clinic', veterinary_care: 'clinic',
  store: 'shop', clothing_store: 'shop', florist: 'shop', electrician: 'trades', plumber: 'trades', painter: 'trades', locksmith: 'trades',
};

export function toCategory(placesType?: string | null): Category {
  if (!placesType) return 'restaurant';
  return CATEGORY_MAP[placesType] ?? (/restaurant/.test(placesType) ? 'restaurant' : /store|shop/.test(placesType) ? 'shop' : 'restaurant');
}

export function validateBrief(b: Partial<Brief>): string[] {
  const errs: string[] = [];
  for (const k of ['slug', 'mode', 'lang', 'category', 'name', 'tagline', 'intro', 'highlights', 'sources'] as const) {
    if (b[k] === undefined || b[k] === '') errs.push(`missing ${k}`);
  }
  if (b.whatsapp && !/^\d{10,15}$/.test(b.whatsapp)) errs.push('whatsapp must be digits with country code');
  if (b.design?.accent && !/^#[0-9a-f]{6}$/i.test(b.design.accent)) errs.push('design.accent must be a hex color like #c8553d');
  if (b.mode === 'final' && !b.legal?.confirmedAt) errs.push('final mode needs legal.confirmedAt (customer-confirmed data)');
  if (b.mode === 'preview' && b.images && b.images.hero && !b.images.aiGenerated) {
    errs.push('preview may only use AI/placeholder images (rule 4) – set images.aiGenerated or remove');
  }
  for (const k of ['address', 'phone', 'email', 'hours', 'menu'] as const) {
    if (b[k] && !b.sources?.[k]) errs.push(`fact "${k}" needs a source`);
  }
  return errs;
}
