import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Brief } from '../../../scripts/lib/brief.ts';
import { themeFor } from './themes';
import { t } from './i18n';

export const brief: Brief = JSON.parse(readFileSync(import.meta.env.BRIEF_PATH, 'utf8'));
export const theme = themeFor(brief.category, brief.design);
export const s = t(brief.lang);
export const isPreview = brief.mode !== 'final';
export const maker = { name: process.env.BUSINESS_NAME || 'Website-Maschine', url: process.env.BUSINESS_WEBSITE || '' };

export const telHref = brief.phone ? `tel:${brief.phone.replace(/[^\d+]/g, '').replace(/^(?!\+)/, brief.lang === 'pt-BR' ? '+55' : '')}` : undefined;
export const waHref = (text?: string) =>
  brief.whatsapp ? `https://wa.me/${brief.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}` : undefined;
export const routeHref = brief.mapQuery ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(brief.mapQuery)}` : undefined;
export const isFood = ['restaurant', 'cafe', 'bakery', 'bar'].includes(brief.category);

export function bookingHref(): string | undefined {
  if (theme.layout === 'bold') return '/#orcamento';
  const b = brief.booking?.kind;
  if (b === 'url' && brief.booking?.url) return brief.booking.url;
  if (b === 'whatsapp' && brief.whatsapp) return waHref(s.waBookingText(brief.name));
  if (b === 'phone' && telHref) return telHref;
  return '/contato/';
}

const L = brief.labels ?? {};
export const menuLabel = L.menu ?? (isFood ? s.nav.menu : s.nav.services);
export const menuTitle = L.menuTitle ?? (isFood ? s.fullMenu : s.nav.services);
export const seeMenuLabel = L.seeMenu ?? (isFood ? s.seeMenu : s.seeServices);
/** Banner note must match what the pictures really are (rule 4 + honesty). */
export const previewNote = !brief.images || (!brief.images.hero && !brief.images.gallery?.length) ? s.previewNone
  : brief.images.source === 'ai' || brief.images.source === 'stock' || (brief.images.aiGenerated && !brief.images.source) ? s.previewNote : s.previewOwn;
/** Main call-to-action label per category. */
export const ctaLabel = L.cta ?? (['restaurant', 'bar'].includes(brief.category) ? s.book
  : ['cafe', 'bakery', 'shop'].includes(brief.category) ? s.order
  : ['workshop', 'trades'].includes(brief.category) ? s.quoteTitle : s.bookGeneric);
export const ctaShort = L.ctaShort ?? L.cta ?? (['restaurant', 'bar'].includes(brief.category) ? s.bookShort
  : ['cafe', 'bakery', 'shop'].includes(brief.category) ? s.order
  : ['workshop', 'trades'].includes(brief.category) ? s.quoteShort : s.bookGeneric);

const closingBase = ['restaurant', 'bar'].includes(brief.category) ? { title: s.closingTitle, text: s.closingText }
  : ['workshop', 'trades'].includes(brief.category) ? s.closingQuote
  : ['shop', 'cafe', 'bakery'].includes(brief.category) ? s.closingShop : s.closingService;
export const closing = { title: L.closingTitle ?? closingBase.title, text: L.closingText ?? closingBase.text };

/** All photos in display order (hero first, no duplicates). Layouts take what they need from the front. */
export const photos: string[] = [...new Set([brief.images?.hero, ...(brief.images?.gallery ?? [])].filter((x): x is string => !!x))];
export const aiImages = !!brief.images && (brief.images.source === 'ai' || (!!brief.images.aiGenerated && !brief.images.source));
export const stockImages = brief.images?.source === 'stock';
/** Label shown on every photo that is not the business's own (rule 4). */
export const imageLabel = aiImages ? s.aiLabel : stockImages ? s.stockLabel : undefined;
export const altFor = (src: string) => brief.images?.alt?.[src] ?? '';
const publicDir = join(dirname(import.meta.env.BRIEF_PATH), 'public');
/** srcset with the 800w variant written by scripts/images.ts, if present. */
export function srcsetFor(src: string, width: number): string | undefined {
  const small = src.replace(/\.webp$/, '-800.webp');
  if (small === src || !existsSync(join(publicDir, small))) return undefined;
  return `${small} 800w, ${src} ${width}w`;
}
