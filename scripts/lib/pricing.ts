// Prices per market and price-test variant (A = base, B = base * PRICE_B_FACTOR).
// Variant B only runs when its Stripe links exist in .env (STRIPE_LINK_<PKG>_B), otherwise everyone gets A.
import { config } from './config.ts';

export type Variant = 'A' | 'B';
export type Pkg = 'basis' | 'plus' | 'pro';
const env = (n: string) => (process.env[n] ?? '').trim();

const base: Record<string, { currency: string; basis: number; plus: number; pro: number }> = {
  BR: { currency: 'BRL', basis: config.prices.basis, plus: config.prices.plus, pro: config.prices.pro },
  DE: { currency: 'EUR', basis: Number(env('PRICE_BASIC_DE') || 490), plus: Number(env('PRICE_PLUS_DE') || 990), pro: Number(env('PRICE_PRO_DE') || 1490) },
  US: { currency: 'USD', basis: Number(env('PRICE_BASIC_US') || 149), plus: Number(env('PRICE_PLUS_US') || 349), pro: Number(env('PRICE_PRO_US') || 599) },
};

export function price(market: string, pkg: Pkg, variant: Variant = 'A'): { amount: number; currency: string } {
  const t = base[market] ?? base.BR;
  const f = variant === 'B' ? Number(env('PRICE_B_FACTOR') || 1.3) : 1;
  return { amount: Math.round((t[pkg] * f) / 10) * 10 - (variant === 'B' ? 3 : 0), currency: t.currency };
}

export function fmt(market: string, pkg: Pkg, variant: Variant = 'A'): string {
  const { amount, currency } = price(market, pkg, variant);
  return currency === 'BRL' ? `R$ ${amount.toLocaleString('pt-BR')}` : currency === 'EUR' ? `${amount.toLocaleString('de-DE')} €` : `$${amount}`;
}

/** Stripe link for a package, market and variant (empty if the human has not created it yet). */
export function link(market: string, pkg: Pkg, variant: Variant = 'A'): string {
  const key = { basis: 'BASIC', plus: 'PLUS', pro: 'PRO' }[pkg];
  const mk = market === 'BR' ? '' : `_${market}`;
  return env(`STRIPE_LINK_${key}${mk}${variant === 'B' ? '_B' : ''}`);
}

export const variantBEnabled = (market: string) => (['basis', 'plus', 'pro'] as Pkg[]).every((p) => link(market, p, 'B'));
