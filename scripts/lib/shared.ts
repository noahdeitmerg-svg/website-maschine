// Files in data/shared/ are committed to git so both people see the same
// suppression list and the same claimed businesses (no double contact).
import { readFileSync, appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { ROOT } from './config.ts';

const DIR = process.env.SHARED_DIR ?? join(ROOT, 'data', 'shared');
const SPERR = join(DIR, 'sperrliste.csv');
const CLAIMED = join(DIR, 'claimed.csv');

function rows(file: string): string[][] {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split(','));
}

export function claimedBy(placeId: string): string | undefined {
  return rows(CLAIMED).find((r) => r[0] === placeId)?.[1];
}

export function claim(placeId: string, owner: string): void {
  if (!claimedBy(placeId)) appendFileSync(CLAIMED, `${placeId},${owner},${new Date().toISOString().slice(0, 10)}\n`);
}

/** Add to suppression list (file + db). value = lowercase email or "@domain". */
export function block(db: DatabaseSync, value: string, reason: string): void {
  const v = value.trim().toLowerCase();
  if (!rows(SPERR).some((r) => r[0] === v)) {
    appendFileSync(SPERR, `${v},${reason.replace(/[,\n]/g, ' ')},${new Date().toISOString().slice(0, 10)}\n`);
  }
  db.prepare('INSERT OR IGNORE INTO sperrliste(value, reason) VALUES (?, ?)').run(v, reason);
}

/** Pull the shared file into the local db (call at start of every run). */
export function syncSperrliste(db: DatabaseSync): number {
  const stmt = db.prepare('INSERT OR IGNORE INTO sperrliste(value, reason, added_at) VALUES (?, ?, ?)');
  let n = 0;
  for (const [v, reason, at] of rows(SPERR)) if (v) { stmt.run(v, reason ?? '', at ?? new Date().toISOString()); n++; }
  return n;
}
