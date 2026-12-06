// Housekeeping (runs daily):
//  - delete preview sites older than PREVIEW_TTL_DAYS (rule 4)
//  - clear Google Places content older than PLACES_CACHE_DAYS; place_id stays (Google terms)
import { config } from './lib/config.ts';
import { openDb } from './lib/db.ts';
import { deleteProject } from './lib/cloudflare.ts';

export async function purge(): Promise<{ previews: number; places: number }> {
  const db = openDb();
  const due = db.prepare("SELECT id, project FROM previews WHERE kind = 'preview' AND deleted_at IS NULL AND expires_at < datetime('now')").all() as { id: number; project: string | null }[];
  let previews = 0;
  for (const p of due) {
    try {
      if (p.project && config.cloudflare.token) await deleteProject(p.project);
      db.prepare("UPDATE previews SET deleted_at = datetime('now') WHERE id = ?").run(p.id);
      previews++;
    } catch (e) { console.error(`Vorschau ${p.project}: ${(e as Error).message}`); }
  }
  // customers (bezahlt/live/uebergeben) gave us their data themselves – keep those
  const r = db.prepare(`UPDATE leads SET name = NULL, address = NULL, phone = NULL, rating = NULL, rating_count = NULL, maps_url = NULL
    WHERE places_fetched_at < datetime('now', ?) AND name IS NOT NULL AND status NOT IN ('bezahlt','live','uebergeben')`)
    .run(`-${config.placesCacheDays} days`);
  return { previews, places: Number(r.changes) };
}

if (process.argv[1]?.endsWith('purge.ts')) purge().then((r) => console.log(`Gelöscht: ${r.previews} Vorschauen, ${r.places} Places-Caches`));
