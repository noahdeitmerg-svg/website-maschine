import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DB_PATH = process.env.DB_PATH ?? join(root, 'data', 'leads.db');

export function openDb(): DatabaseSync {
  mkdirSync(dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec(readFileSync(join(root, 'scripts', 'schema.sql'), 'utf8'));
  return db;
}

export function isBlocked(db: DatabaseSync, email: string): boolean {
  const e = email.trim().toLowerCase();
  const domain = '@' + e.split('@')[1];
  return !!db.prepare('SELECT 1 FROM sperrliste WHERE value IN (?, ?)').get(e, domain);
}

/** Increments today's counter; throws if the cap would be exceeded. */
export function useQuota(db: DatabaseSync, kind: string, cap: number, n = 1): void {
  const day = new Date().toISOString().slice(0, 10);
  const row = db.prepare('SELECT count FROM usage WHERE day = ? AND kind = ?').get(day, kind) as { count: number } | undefined;
  const used = row?.count ?? 0;
  if (used + n > cap) throw new Error(`Daily cap reached for ${kind}: ${used}/${cap}`);
  db.prepare('INSERT INTO usage(day, kind, count) VALUES (?, ?, ?) ON CONFLICT(day, kind) DO UPDATE SET count = count + ?')
    .run(day, kind, n, n);
}
