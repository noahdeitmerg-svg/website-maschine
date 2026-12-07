// Step 7b – Stripe: mark leads as paid.
// We POLL Stripe instead of running a webhook server: works from a laptop, no public URL needed.
// Payment Links get ?client_reference_id=<slug> appended (see mailtext.yesReply), so each payment maps to a lead.
// Optional webhook handler for a hosted setup: see handleEvent() (used by scripts/dashboard.ts /stripe/webhook).
// Usage: node scripts/payments.ts
import Stripe from 'stripe';
import { config, requireEnv } from './lib/config.ts';
import { openDb, setStatus } from './lib/db.ts';
import { recordRevenue } from './cashflow.ts';

const db = openDb();

function packageFor(amount: number): 'basis' | 'plus' | 'pro' | 'hosting' {
  const p = config.prices;
  const m = amount / 100;
  if (m >= p.pro) return 'pro';
  if (m >= p.plus) return 'plus';
  if (m >= p.basis) return 'basis';
  return 'hosting';
}

export function recordPayment(s: Pick<Stripe.Checkout.Session, 'id' | 'client_reference_id' | 'amount_total' | 'currency' | 'created' | 'payment_status'>): string | undefined {
  if (s.payment_status !== 'paid' || !s.client_reference_id) return;
  const lead = db.prepare('SELECT id, slug, status, market FROM leads WHERE slug = ?').get(s.client_reference_id) as { id: number; slug: string; status: string; market: string } | undefined;
  if (!lead) return;
  const r = db.prepare('INSERT OR IGNORE INTO payments (lead_id, package, amount_cents, currency, stripe_ref, paid_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(lead.id, packageFor(s.amount_total ?? 0), s.amount_total ?? 0, (s.currency ?? '').toUpperCase(), s.id, new Date(s.created * 1000).toISOString());
  if (r.changes) recordRevenue(db, lead.market, s.amount_total ?? 0, s.currency ?? 'eur', s.id, lead.slug);
  if (r.changes && !['live', 'uebergeben'].includes(lead.status)) setStatus(db, lead.id, 'bezahlt');
  return r.changes ? lead.slug : undefined;
}

export async function handleEvent(rawBody: string, signature: string): Promise<string | undefined> {
  const stripe = new Stripe(config.stripe.secret);
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? '';
  const ev = stripe.webhooks.constructEvent(rawBody, signature, secret);
  if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
    return recordPayment(ev.data.object as Stripe.Checkout.Session);
  }
}

export async function poll(): Promise<string[]> {
  requireEnv('STRIPE_SECRET_KEY');
  const stripe = new Stripe(config.stripe.secret);
  const last = db.prepare('SELECT max(paid_at) AS t FROM payments').get() as { t: string | null };
  const since = Math.floor((last.t ? new Date(last.t).getTime() : Date.now() - 60 * 864e5) / 1000) - 3600;
  const paid: string[] = [];
  for await (const s of stripe.checkout.sessions.list({ created: { gte: since }, limit: 100 })) {
    const slug = recordPayment(s);
    if (slug) paid.push(slug);
  }
  return paid;
}

if (process.argv[1]?.endsWith('payments.ts')) {
  poll().then((p) => console.log(p.length ? `Neu bezahlt: ${p.join(', ')}` : 'Keine neuen Zahlungen.'))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
