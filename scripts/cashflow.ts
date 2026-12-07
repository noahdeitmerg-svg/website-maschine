// Cashflow: budget ledger, price test (A/B), weekly report.
// Usage:
//   node scripts/cashflow.ts report [--days 30]        costs, revenue, budget left, conversion per variant
//   node scripts/cashflow.ts spend --market DE --channel ads --eur 12.5 [--note "..."]
//   node scripts/cashflow.ts variant --slug x          show/assign price variant for a lead
import type { DatabaseSync } from 'node:sqlite';
import { config } from './lib/config.ts';
import { openDb } from './lib/db.ts';
import { arg } from './lib/util.ts';
import { variantBEnabled, type Variant } from './lib/pricing.ts';

const toEurCents = (cents: number, currency: string) =>
  currency === 'EUR' ? cents : currency === 'BRL' ? Math.round(cents / config.budget.eurToBrl) : Math.round(cents * 0.93); // USD ≈ 0.93 EUR

export function recordCost(db: DatabaseSync, market: string, channel: string, eur: number, note = '', ref?: string): void {
  db.prepare("INSERT OR IGNORE INTO ledger (kind, market, channel, amount_cents, currency, ref, note) VALUES ('cost', ?, ?, ?, 'EUR', ?, ?)")
    .run(market, channel, Math.round(eur * 100), ref ?? null, note);
}

export function recordRevenue(db: DatabaseSync, market: string, cents: number, currency: string, ref: string, note = ''): void {
  db.prepare("INSERT OR IGNORE INTO ledger (kind, market, channel, amount_cents, currency, ref, note) VALUES ('revenue', ?, 'stripe', ?, ?, ?, ?)")
    .run(market, cents, currency.toUpperCase(), ref, note);
}

/** Budget per market in EUR cents: total * share. Revenue is NOT added back automatically (hard cap on own money). */
export function budgetLeft(db: DatabaseSync, market: string): number {
  const share = market === 'DE' ? config.budget.shareDE : 1 - config.budget.shareDE;
  const cap = Math.round(config.budget.totalEur * 100 * share);
  const spent = (db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS s FROM ledger WHERE kind='cost' AND market IN (?, 'ALL')").get(market) as { s: number }).s;
  return cap - spent;
}

export class BudgetError extends Error {}
/** Throws if the market's budget cannot cover the cost. Call before spending. */
export function requireBudget(db: DatabaseSync, market: string, eur: number): void {
  if (budgetLeft(db, market) < Math.round(eur * 100)) throw new BudgetError(`Budget ${market} aufgebraucht (${(budgetLeft(db, market) / 100).toFixed(2)} € übrig)`);
}

type Stat = { variant: Variant; sent: number; paid: number };
export function variantStats(db: DatabaseSync, market: string): Stat[] {
  return (['A', 'B'] as Variant[]).map((v) => {
    const r = db.prepare(`SELECT count(*) AS sent, SUM(CASE WHEN l.status IN ('bezahlt','live','uebergeben') THEN 1 ELSE 0 END) AS paid
      FROM lead_variant lv JOIN leads l ON l.id = lv.lead_id WHERE lv.variant = ? AND l.market = ?`).get(v, market) as { sent: number; paid: number | null };
    return { variant: v, sent: r.sent, paid: r.paid ?? 0 };
  });
}

/** Revenue per lead shown (not just conversion): a higher price with fewer sales can still win. */
function revenuePerLead(db: DatabaseSync, market: string, v: Variant): number {
  const r = db.prepare(`SELECT count(DISTINCT lv.lead_id) AS n, COALESCE(SUM(p.amount_cents),0) AS rev FROM lead_variant lv
    JOIN leads l ON l.id = lv.lead_id LEFT JOIN payments p ON p.lead_id = l.id WHERE lv.variant = ? AND l.market = ?`).get(v, market) as { n: number; rev: number };
  return r.n ? r.rev / r.n : 0;
}

/** Variant for a lead: sticky once assigned. Until both have enough samples alternate; then 85% exploit the better revenue/lead, 15% explore. */
export function pickVariant(db: DatabaseSync, leadId: number, market: string, rand = Math.random): Variant {
  const have = db.prepare('SELECT variant FROM lead_variant WHERE lead_id = ?').get(leadId) as { variant: Variant } | undefined;
  if (have) return have.variant;
  let v: Variant = 'A';
  if (variantBEnabled(market)) {
    const [a, b] = variantStats(db, market);
    const min = config.budget.minSamplesPerVariant;
    if (a.sent < min || b.sent < min) v = a.sent <= b.sent ? 'A' : 'B';
    else {
      const better: Variant = revenuePerLead(db, market, 'B') > revenuePerLead(db, market, 'A') ? 'B' : 'A';
      v = rand() < 0.85 ? better : better === 'A' ? 'B' : 'A';
    }
  }
  db.prepare('INSERT INTO lead_variant (lead_id, variant) VALUES (?, ?)').run(leadId, v);
  return v;
}

export function report(db: DatabaseSync, days = 30): string {
  const since = `-${days} days`;
  const sum = (kind: string, market?: string) => {
    const rows = db.prepare(`SELECT amount_cents AS c, currency FROM ledger WHERE kind = ? AND day >= date('now', ?) ${market ? "AND market IN (?, 'ALL')" : ''}`)
      .all(...(market ? [kind, since, market] : [kind, since])) as { c: number; currency: string }[];
    return rows.reduce((s, r) => s + toEurCents(r.c, r.currency), 0);
  };
  const eur = (c: number) => `${(c / 100).toFixed(2)} €`;
  const costs = sum('cost'), rev = sum('revenue');
  const L = [`Cashflow der letzten ${days} Tage (Umrechnung: 1 € = ${config.budget.eurToBrl} R$)`,
    `Ausgaben ${eur(costs)} · Einnahmen ${eur(rev)} · Saldo ${eur(rev - costs)}`,
    `Startbudget ${config.budget.totalEur} € → ${costs === 0 && rev === 0 ? 'noch nichts ausgegeben, noch nichts eingenommen' : rev >= costs ? 'Break-even erreicht, Budget wieder drin' : `noch ${eur(costs - rev)} bis Break-even`}`, ''];
  for (const m of ['DE', 'BR']) {
    const [a, b] = variantStats(db, m);
    const leads = db.prepare("SELECT status, count(*) AS n FROM leads WHERE market = ? GROUP BY status").all(m) as { status: string; n: number }[];
    L.push(`${m}: Budget übrig ${eur(budgetLeft(db, m))} · Ausgaben ${eur(sum('cost', m))} · Einnahmen ${eur(sum('revenue', m))}`,
      `   Leads: ${leads.map((x) => `${x.status} ${x.n}`).join(', ') || 'keine'}`,
      `   Preistest: A ${a.paid}/${a.sent} bezahlt` + (variantBEnabled(m) ? ` · B ${b.paid}/${b.sent} bezahlt` : ' · B aus (Stripe-Links _B fehlen)'));
  }
  return L.join('\n');
}

if (process.argv[1]?.endsWith('cashflow.ts')) {
  const db = openDb();
  const cmd = process.argv[2];
  if (cmd === 'report') console.log(report(db, Number(arg('days', '30'))));
  else if (cmd === 'spend') { recordCost(db, arg('market', 'ALL') ?? 'ALL', arg('channel', 'tools')!, Number(arg('eur', '0')), arg('note', '') ?? ''); console.log('Gebucht.'); }
  else if (cmd === 'variant') { const l = db.prepare('SELECT id, market FROM leads WHERE slug = ?').get(arg('slug') ?? '') as { id: number; market: string } | undefined; console.log(l ? pickVariant(db, l.id, l.market) : 'Lead nicht gefunden'); }
  else console.log('Befehle: report | spend | variant');
}
