import { createRequire } from 'node:module';
import type * as PW from 'playwright';

export function slugify(s: string): string {
  return s
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'lead';
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return def;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : 'true';
}

/** Playwright (dependency). Browser: `npx playwright install chromium` once per computer. */
export function playwright(): typeof PW {
  return createRequire(import.meta.url)('playwright');
}

const SOCIAL_HOSTS = ['instagram.com', 'facebook.com', 'fb.com', 'linktr.ee', 'wa.me', 'whatsapp.com',
  'tiktok.com', 'ifood.com.br', 'goomer.app', 'linkme.bio', 'beacons.ai', 'taplink.cc', 'sites.google.com', 'business.site'];

/** "none" | "social" (only Instagram/iFood/Linktree...) | "own" */
export function websiteKind(url?: string | null): 'none' | 'social' | 'own' {
  if (!url) return 'none';
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return SOCIAL_HOSTS.some((h) => host === h || host.endsWith('.' + h)) ? 'social' : 'own';
  } catch {
    return 'none';
  }
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const EMAIL_JUNK = /(sentry|wixpress|example\.|domain\.com|email\.com|yourdomain|\.png|\.jpg|\.jpeg|\.gif|\.webp|\.svg|@2x|godaddy|cloudflare)/i;

/** Extract real-looking emails from text/HTML. Never guesses addresses. */
export function extractEmails(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(EMAIL_RE)) {
    const e = m[0].toLowerCase().replace(/^mailto:/, '').replace(/[.,;]+$/, '');
    if (!EMAIL_JUNK.test(e)) found.add(e);
  }
  return [...found];
}

/** Prefer addresses on the business's own domain, then generic role addresses. */
export function pickEmail(emails: string[], siteUrl?: string | null): string | undefined {
  if (!emails.length) return undefined;
  let host = '';
  try { host = siteUrl ? new URL(siteUrl).hostname.replace(/^www\./, '') : ''; } catch { /* ignore */ }
  const score = (e: string) =>
    (host && e.endsWith('@' + host) ? 10 : 0) +
    (/^(contato|contact|info|reservas?|atendimento|ola|oi|hello|kontakt)@/.test(e) ? 5 : 0) -
    (/^(no-?reply|naoresponda|privacy|privacidade|dpo|lgpd)@/.test(e) ? 20 : 0);
  return [...emails].sort((a, b) => score(b) - score(a))[0];
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
