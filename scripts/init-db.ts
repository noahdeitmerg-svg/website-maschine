import { openDb, DB_PATH } from './lib/db.ts';
const db = openDb();
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();
console.log(`DB ready: ${DB_PATH}`);
console.log(tables.map((t: any) => t.name).join(', '));
