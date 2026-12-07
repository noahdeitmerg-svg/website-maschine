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
  places?: { name: string; address: string; note?: string; hours: { days: string; time: string }[] }[]; // several locations, each with own hours
  menu?: { section: string; items: { name: string; desc?: string; price?: string; image?: string; color?: string }[] }[]; // image/color: product photo + its own backdrop colour (shelf layout)
  menuNote?: string;               // e.g. "Cardápio de exemplo – valores a confirmar"
  faq?: { q: string; a: string }[];       // only real answers (from business or customer)
  steps?: { title: string; text: string }[]; // "how it works" – our own copy, process only (no facts)
  socials?: { instagram?: string; facebook?: string; ifood?: string; tiktok?: string };
  booking?: { kind: 'whatsapp' | 'form' | 'phone' | 'url'; url?: string };
  mapQuery?: string;               // address string for the map facade
  images?: Images;                 // paths in sites/<slug>/public, e.g. /img/site-01.webp
  legal?: {                        // ONLY customer-confirmed data (final mode)
    legalName?: string; taxId?: string; address?: string; email?: string; responsible?: string; confirmedAt?: string;
  };
  domain?: string;                 // final custom domain
  design?: {                        // overrides of the category theme – derive them from the shop's own material (DESIGN.md)
    layout?: 'editorial' | 'arch' | 'split' | 'bold' | 'shelf'; mode?: 'light' | 'dark'; accent?: string;
    palette?: { bg?: string; surface?: string; ink?: string; muted?: string; line?: string; deep?: string; deepInk?: string; accentInk?: string };
    fonts?: { display?: string; body?: string };   // keys of FONT_FILES in templates/src/lib/fonts.ts
    radius?: string; displayWeight?: number;
  };
  labels?: { menu?: string; menuTitle?: string; seeMenu?: string; cta?: string; ctaShort?: string; closingTitle?: string; closingText?: string }; // wording that fits this business (e.g. "Sortiment" for a roastery)
  sources: Record<string, string>; // field -> URL or "own copy" / "customer form <date>"
};

export type Images = {
  hero?: string;
  gallery?: string[];
  alt?: Record<string, string>;    // path -> alt text (own words)
  // where the pictures come from – decides where they may be shown (rule 4):
  // website/customer = the business's own photos → need consent before anything is published
  // ai = generated examples → allowed in previews, always labelled on the image
  // stock = free-licence photos (Pexels/Pixabay) – allowed in previews, labelled as illustrative, credited in the footer
  source?: 'website' | 'customer' | 'ai' | 'stock';
  credits?: { file: string; author: string; url: string; provider: 'Pexels' | 'Pixabay' }[];
  aiGenerated?: boolean;           // legacy flag, same as source: 'ai'
  consent?: { by: string; at: string; how: string }; // who agreed, when (ISO date), how (e.g. "WhatsApp an Noah")
};

/** True when the brief shows pictures that belong to the business (not AI). */
export function usesOwnerImages(b: Partial<Brief>): boolean {
  const i = b.images;
  if (!i || (!i.hero && !i.gallery?.length)) return false;
  return !(i.source === 'ai' || i.source === 'stock' || (i.aiGenerated && !i.source));
}

/** Owner photos without recorded consent may only be built locally (shown in person), never deployed. */
export function needsImageConsent(b: Partial<Brief>): boolean {
  return usesOwnerImages(b) && !(b.images?.consent?.by && b.images.consent.at);
}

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
  return CATEGORY_MAP[placesType] ?? (/restaurant/.test(placesType) ? 'restaurant' : /store|shop/.test(placesType) ? 'shop' : /contractor|roof|carpent|handyman|hvac/.test(placesType) ? 'trades' : 'restaurant');
}

export function validateBrief(b: Partial<Brief>, opts: { publish?: boolean } = {}): string[] {
  const errs: string[] = [];
  for (const k of ['slug', 'mode', 'lang', 'category', 'name', 'tagline', 'intro', 'highlights', 'sources'] as const) {
    if (b[k] === undefined || b[k] === '') errs.push(`missing ${k}`);
  }
  if (b.whatsapp && !/^\d{10,15}$/.test(b.whatsapp)) errs.push('whatsapp must be digits with country code');
  if (b.design?.accent && !/^#[0-9a-f]{6}$/i.test(b.design.accent)) errs.push('design.accent must be a hex color like #c8553d');
  if (b.mode === 'final' && !b.legal?.confirmedAt) errs.push('final mode needs legal.confirmedAt (customer-confirmed data)');
  if ((opts.publish ?? true) && needsImageConsent(b)) {
    errs.push('photos of the business need consent before publishing (rule 4) – set images.consent {by, at, how}, use AI images, or build with --local');
  }
  if (b.images?.consent?.at && Number.isNaN(Date.parse(b.images.consent.at))) errs.push('images.consent.at must be an ISO date');
  for (const k of ['address', 'phone', 'email', 'hours', 'menu'] as const) {
    if (b[k] && !b.sources?.[k]) errs.push(`fact "${k}" needs a source`);
  }
  return errs;
}
