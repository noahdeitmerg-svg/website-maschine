// Step 7a – read replies, classify, act:
//   ja       -> status geantwortet + reply draft with Stripe links + form
//   frage    -> status geantwortet, human answers (shown in dashboard)
//   nein     -> kein_interesse + sperrliste
//   abmelden -> abgemeldet + sperrliste (immediately, shared with partner)
// Usage: node scripts/inbox.ts [--since 2026-12-01]
import { config } from './lib/config.ts';
import { openDb, setStatus } from './lib/db.ts';
import { block } from './lib/shared.ts';
import { classify, type Klass } from './lib/classify.ts';
import { readInbox, type Incoming } from './lib/mailer.ts';
import { yesReply } from './lib/mailtext.ts';
import { pickVariant } from './cashflow.ts';
import { arg } from './lib/util.ts';

const db = openDb();

export function handleIncoming(msg: Incoming): { lead?: string; klass?: Klass } {
  if (db.prepare('SELECT 1 FROM mails WHERE message_id = ?').get(msg.id)) return {};
  const lead = db.prepare(`SELECT l.* FROM leads l JOIN mails m ON m.lead_id = l.id
    WHERE m.direction = 'out' AND lower(m.to_address) = ? ORDER BY m.id DESC LIMIT 1`).get(msg.from.toLowerCase()) as
    { id: number; slug: string; name: string | null; market: string; status: string } | undefined;
  if (!lead) return {};
  const klass = classify(msg.subject, msg.text);
  db.prepare("INSERT INTO mails (lead_id, kind, direction, to_address, subject, body, state, classification, message_id) VALUES (?, 'antwort', 'in', ?, ?, ?, 'empfangen', ?, ?)")
    .run(lead.id, msg.from, msg.subject, msg.text.slice(0, 20000), klass, msg.id);
  // cancel any pending follow-up
  db.prepare("DELETE FROM mails WHERE lead_id = ? AND kind = 'folgemail' AND state IN ('entwurf','freigegeben')").run(lead.id);

  if (klass === 'abmelden') { block(db, msg.from, 'abgemeldet'); setStatus(db, lead.id, 'abgemeldet'); }
  else if (klass === 'nein') { block(db, msg.from, 'kein interesse'); setStatus(db, lead.id, 'kein_interesse'); }
  else {
    if (!['bezahlt', 'live', 'uebergeben'].includes(lead.status)) setStatus(db, lead.id, 'geantwortet');
    if (klass === 'ja') {
      const r = yesReply({ name: (lead.name ?? lead.slug).replace(/\s*\(Teste\)\s*$/, ''), lang: lead.market === 'US' ? 'en' : lead.market === 'DE' ? 'de' : 'pt-BR', slug: lead.slug, market: lead.market, variant: pickVariant(db, lead.id, lead.market) });
      db.prepare("INSERT INTO mails (lead_id, kind, direction, to_address, subject, body, html, state) VALUES (?, 'antwort', 'out', ?, ?, ?, ?, 'entwurf')")
        .run(lead.id, msg.from, r.subject, r.text, r.html);
    }
  }
  return { lead: lead.slug, klass };
}

async function main() {
  const last = db.prepare("SELECT max(created_at) AS t FROM mails WHERE direction = 'in'").get() as { t: string | null };
  const since = arg('since') ?? (last.t ? new Date(last.t + 'Z').toISOString() : new Date(Date.now() - 14 * 864e5).toISOString());
  const msgs = await readInbox(since);
  const counts: Record<string, number> = {};
  for (const m of msgs) {
    const r = handleIncoming(m);
    if (r.klass) counts[r.klass] = (counts[r.klass] ?? 0) + 1;
  }
  console.log(`Posteingang (${config.mail.provider}): ${msgs.length} neu, zugeordnet: ${JSON.stringify(counts)}`);
}

if (process.argv[1]?.endsWith('inbox.ts')) main().catch((e) => { console.error(e.message); process.exit(1); });
