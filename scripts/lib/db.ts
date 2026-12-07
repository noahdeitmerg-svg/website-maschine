import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ROOT } from './config.ts';

export const DB_PATH = process.env.DB_PATH ?? join(ROOT, 'data', 'leads.db');

export type Lead = {
  id: number; place_id: string; slug: string; owner: string; market: string; category: string | null;
  name: string | null; address: string | null; phone: string | null; website: string | null; website_kind: 'none' | 'social' | 'own' | null; maps_url: string | null;
  rating: number | null; rating_count: number | null; contact_email: string | null; email_source: string | null;
  status: string; places_fetched_at: string | null; created_at: string; updated_at: string;
};

let cached: DatabaseSync | undefined;
export function openDb(): DatabaseSync {
  if (cached) return cached;
  mkdirSync(dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA busy_timeout = 5000'); // dashboard and its background jobs write to the same file
  db.exec(readFileSync(join(ROOT, 'scripts', 'schema.sql'), 'utf8'));
  cached = db;
  return db;
}

export function getLead(db: DatabaseSync, slugOrId: string | number): Lead {
  const lead = db.prepare('SELECT * FROM leads WHERE slug = ? OR id = ?').get(String(slugOrId), Number(slugOrId) || -1) as Lead | undefined;
  if (!lead) throw new Error(`Lead nicht gefunden: ${slugOrId}`);
  return lead;
}

export function setStatus(db: DatabaseSync, leadId: number, status: string): void {
  db.prepare("UPDATE leads SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, leadId);
}

export function isBlocked(db: DatabaseSync, email: string): boolean {
  const e = email.trim().toLowerCase();
  const domain = '@' + e.split('@')[1];
  return !!db.prepare('SELECT 1 FROM sperrliste WHERE value IN (?, ?)').get(e, domain);
}

export function usedToday(db: DatabaseSync, kind: string): number {
  const day = new Date().toISOString().slice(0, 10);
  const row = db.prepare('SELECT count FROM usage WHERE day = ? AND kind = ?').get(day, kind) as { count: number } | undefined;
  return row?.count ?? 0;
}

/** Increments today's counter; throws if the cap would be exceeded. */
export function useQuota(db: DatabaseSync, kind: string, cap: number, n = 1): void {
  const day = new Date().toISOString().slice(0, 10);
  const used = usedToday(db, kind);
  if (used + n > cap) throw new QuotaError(`Tageslimit erreicht für ${kind}: ${used}/${cap}`);
  db.prepare('INSERT INTO usage(day, kind, count) VALUES (?, ?, ?) ON CONFLICT(day, kind) DO UPDATE SET count = count + ?')
    .run(day, kind, n, n);
}

export class QuotaError extends Error {}
