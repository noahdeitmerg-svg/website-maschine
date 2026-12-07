// Step 6 – outreach: drafts, approval, sending, follow-ups. Phase 1: nothing leaves without a human approval.
// Usage:
//   node scripts/outreach.ts draft            create first-mail drafts (BR/US) or letters (DE)
//   node scripts/outreach.ts followups        create follow-up drafts (once, after FOLLOWUP_AFTER_DAYS)
//   node scripts/outreach.ts list             show drafts waiting for approval
//   node scripts/outreach.ts approve --id 3 [--by noah]   |  approve --all --by noah
//   node scripts/outreach.ts send             send approved mails (respects caps + sperrliste)
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import QRCode from 'qrcode';
import { config, ROOT } from './lib/config.ts';
import { openDb, setStatus, isBlocked, useQuota, usedToday, QuotaError, type Lead } from './lib/db.ts';
import { syncSperrliste } from './lib/shared.ts';
import { firstMail, followUp } from './lib/mailtext.ts';
import { sendMail } from './lib/mailer.ts';
import { arg, escapeHtml, playwright, today } from './lib/util.ts';
import type { Finding } from './lib/score.ts';
import { existsSync, readFileSync } from 'node:fs';
import { pickVariant, requireBudget, BudgetError } from './cashflow.ts';
import { fmt } from './lib/pricing.ts';

const db = openDb();

type Row = Lead & { preview_url: string; findings: string };

function candidates(status: string): Row[] {
  return db.prepare(`SELECT l.*, p.url AS preview_url, a.findings FROM leads l
    JOIN previews p ON p.id = (SELECT id FROM previews WHERE lead_id = l.id AND kind = 'preview' AND deleted_at IS NULL ORDER BY id DESC LIMIT 1)
    JOIN analyses a ON a.id = (SELECT id FROM analyses WHERE lead_id = l.id ORDER BY id DESC LIMIT 1)
    WHERE l.status = ? AND l.owner = ?`).all(status, config.owner) as Row[];
}

const lang = (market: string) => (market === 'US' ? 'en' : 'pt-BR') as 'pt-BR' | 'en';

/** Letters drafted but not posted yet – their cost is already reserved. */
const pendingLetters = () => (db.prepare("SELECT count(*) AS n FROM mails WHERE kind = 'brief' AND state = 'entwurf'").get() as { n: number }).n;

export async function draft(onlyLeadId?: number): Promise<{ mails: number; letters: number; noContact: string[] }> {
  let mails = 0, letters = 0, noContact: string[] = [];
  for (const l of candidates('vorschau_gebaut')) {
    if (onlyLeadId && l.id !== onlyLeadId) continue;
    const findings = JSON.parse(l.findings) as Finding[];
    const name = (l.name ?? l.slug).replace(/\s*\(Teste\)\s*$/, '');
    if (l.market !== 'BR' && l.market !== 'US') { // DE/EU and unknown markets: no cold email, letter only
      // every letter costs print + postage: stop when the market's budget is used up
      try { requireBudget(db, 'DE', config.budget.letterCostEur * (1 + pendingLetters())); } catch (e) { if (e instanceof BudgetError) { console.log(e.message); break; } throw e; }
      await letter(l, name, findings);
      setStatus(db, l.id, 'entwurf');
      letters++;
      continue;
    }
    if (!l.contact_email) { noContact.push(`${name} (${l.phone ?? 'kein Telefon'})`); continue; }
    if (isBlocked(db, l.contact_email)) { setStatus(db, l.id, 'abgemeldet'); continue; }
    const m = firstMail({ name, findings, previewUrl: l.preview_url, lang: lang(l.market), price: fmt(l.market, 'basis', pickVariant(db, l.id, l.market)) });
    db.prepare("INSERT INTO mails (lead_id, kind, direction, to_address, subject, body, html, state) VALUES (?, 'erstmail', 'out', ?, ?, ?, ?, 'entwurf')")
      .run(l.id, l.contact_email, m.subject, m.text, m.html);
    setStatus(db, l.id, 'entwurf');
    mails++;
  }
  console.log(`Entwürfe: ${mails} Mails, ${letters} Briefe.`);
  if (noContact.length) console.log(`Ohne E-Mail (nur persönlich/telefonisch möglich): ${noContact.join('; ')}`);
  return { mails, letters, noContact };
}

export function followups(): void {
  const due = db.prepare(`SELECT l.*, p.url AS preview_url, a.findings, m.sent_at, m.to_address FROM leads l
    JOIN mails m ON m.lead_id = l.id AND m.kind = 'erstmail' AND m.state = 'gesendet'
    JOIN previews p ON p.id = (SELECT id FROM previews WHERE lead_id = l.id AND kind = 'preview' ORDER BY id DESC LIMIT 1)
    JOIN analyses a ON a.id = (SELECT id FROM analyses WHERE lead_id = l.id ORDER BY id DESC LIMIT 1)
    WHERE l.status = 'gesendet' AND l.owner = ? AND m.sent_at <= datetime('now', ?)
      AND NOT EXISTS (SELECT 1 FROM mails f WHERE f.lead_id = l.id AND f.kind = 'folgemail')
      AND NOT EXISTS (SELECT 1 FROM mails i WHERE i.lead_id = l.id AND i.direction = 'in')`)
    .all(config.owner, `-${config.mail.followUpDays} days`) as (Row & { to_address: string })[];
  for (const l of due) {
    if (isBlocked(db, l.to_address)) continue;
    const m = followUp({ name: (l.name ?? l.slug).replace(/\s*\(Teste\)\s*$/, ''), findings: [], previewUrl: l.preview_url, lang: lang(l.market) });
    db.prepare("INSERT INTO mails (lead_id, kind, direction, to_address, subject, body, html, state) VALUES (?, 'folgemail', 'out', ?, ?, ?, ?, 'entwurf')")
      .run(l.id, l.to_address, m.subject, m.text, m.html);
  }
  console.log(`Folge-Mail-Entwürfe: ${due.length}`);
}

export function approve(id: number | 'all', by: string): number {
  const r = id === 'all'
    ? db.prepare("UPDATE mails SET state = 'freigegeben', approved_by = ? WHERE state = 'entwurf' AND direction = 'out' AND kind != 'brief'").run(by)
    : db.prepare("UPDATE mails SET state = 'freigegeben', approved_by = ? WHERE id = ? AND state = 'entwurf'").run(by, id);
  return Number(r.changes);
}

export function rejectDraft(id: number): void {
  const m = db.prepare('SELECT lead_id, kind FROM mails WHERE id = ?').get(id) as { lead_id: number; kind: string } | undefined;
  db.prepare("DELETE FROM mails WHERE id = ? AND state = 'entwurf'").run(id);
  if (m?.kind === 'erstmail') setStatus(db, m.lead_id, 'vorschau_gebaut');
}

export async function send(): Promise<{ sent: number; skipped: number; errors: string[] }> {
  syncSperrliste(db);
  const auto = config.mail.sendMode === 'auto' && today() > config.mail.phase1Until;
  const states = auto ? "('freigegeben','entwurf')" : "('freigegeben')";
  const rows = db.prepare(`SELECT m.*, l.owner, l.status AS lead_status FROM mails m JOIN leads l ON l.id = m.lead_id
    WHERE m.direction = 'out' AND m.state IN ${states} AND m.kind IN ('erstmail','folgemail','antwort','uebergabe') ORDER BY m.id`).all() as
    { id: number; lead_id: number; kind: string; to_address: string; subject: string; body: string; html: string; owner: string; lead_status: string }[];
  let sent = 0, skipped = 0;
  const errors: string[] = [];
  for (const m of rows) {
    if (m.owner !== config.owner) { skipped++; continue; }
    if (isBlocked(db, m.to_address) || ['abgemeldet', 'kein_interesse'].includes(m.lead_status)) {
      db.prepare("UPDATE mails SET state = 'fehler' WHERE id = ?").run(m.id);
      skipped++; continue;
    }
    // cold outreach counts against the daily cap; replies to customers do not
    if (['erstmail', 'folgemail'].includes(m.kind)) {
      try { useQuota(db, 'mail', config.caps.mails); } catch (e) { if (e instanceof QuotaError) { errors.push(e.message); break; } throw e; }
    }
    try {
      const id = await sendMail({ to: m.to_address, subject: m.subject, text: m.body, html: m.html });
      db.prepare("UPDATE mails SET state = 'gesendet', sent_at = datetime('now'), message_id = ? WHERE id = ?").run(id ?? null, m.id);
      if (m.kind === 'erstmail') setStatus(db, m.lead_id, 'gesendet');
      if (m.kind === 'uebergabe') setStatus(db, m.lead_id, 'uebergeben');
      sent++;
      await new Promise((r) => setTimeout(r, 20000 + Math.random() * 40000)); // spread sends, looks human, protects reputation
    } catch (e) {
      db.prepare("UPDATE mails SET state = 'fehler' WHERE id = ?").run(m.id);
      errors.push(`#${m.id}: ${(e as Error).message}`);
    }
  }
  return { sent, skipped, errors };
}

/** Germany: no cold email (UWG §7) – printable letter with QR code to the preview. */
async function letter(l: Row, name: string, findings: Finding[]): Promise<void> {
  const qr = await QRCode.toDataURL(l.preview_url, { margin: 1, width: 360 });
  const b = config.business;
  const shotFile = join(ROOT, 'sites', l.slug, 'preview-mobile.png');
  const shot = existsSync(shotFile) ? `data:image/png;base64,${readFileSync(shotFile).toString('base64')}` : '';
  const price = fmt('DE', 'basis', pickVariant(db, l.id, 'DE'));
  const points = findings.slice(0, 2).map((f) => `<li>${escapeHtml(f.de)}</li>`).join('');
  const html = `<!doctype html><html lang="de"><meta charset="utf-8"><style>
    @page{size:A4;margin:22mm 20mm}body{font:11pt/1.5 Georgia,serif;color:#222}
    .from{font-size:8pt;color:#666;border-bottom:1px solid #ccc;margin-top:18mm;width:85mm}.to{margin:3mm 0 18mm;min-height:30mm}
    .qr{float:right;text-align:center;font:8pt Arial;margin:0 0 4mm 6mm}.qr img{width:42mm}.qr .shot{width:42mm;border:1px solid #ccc;border-radius:3mm;margin-bottom:3mm;display:block}</style>
    <div class="from">${escapeHtml([b.name, b.address].filter(Boolean).join(' · '))}</div>
    <div class="to">${escapeHtml(name)}<br>${escapeHtml(l.address ?? '').replace(/, /g, '<br>')}</div>
    <p style="text-align:right">${new Date().toLocaleDateString('de-DE')}</p>
    <p><b>Eine Website-Idee für ${escapeHtml(name)}</b></p>
    <div class="qr">${shot ? `<img class="shot" src="${shot}" alt="">` : ''}<img src="${qr}" alt=""><br>Vorschau ansehen</div>
    <p>Guten Tag,</p>
    <p>beim Blick auf Ihren Online-Auftritt sind mir zwei Dinge aufgefallen:</p><ul>${points}</ul>
    <p>Deshalb habe ich unverbindlich eine Vorschau gebaut, wie eine neue Website für Sie aussehen könnte. Scannen Sie einfach den QR-Code mit dem Handy oder öffnen Sie:<br><b>${escapeHtml(l.preview_url)}</b></p>
    <p>Gefällt sie Ihnen, baue ich sie mit Ihren echten Inhalten fertig und schalte sie in wenigen Tagen live – einmalig ab ${price}.</p>
    <p>Ich freue mich über eine kurze Antwort per E-Mail oder Telefon.</p>
    <p>Mit freundlichen Grüßen<br>${escapeHtml(config.mail.fromName || b.name)}</p>
    <p style="font-size:8pt;color:#666;margin-top:14mm">${escapeHtml([b.name, b.address, b.website, config.mail.fromAddress].filter(Boolean).join(' · '))}<br>
    Sie möchten keine Post mehr von uns? Kurze Nachricht genügt – wir tragen Sie sofort aus.</p></html>`;
  const { chromium } = playwright();
  const br = await chromium.launch();
  const pg = await br.newPage();
  await pg.setContent(html, { waitUntil: 'load' });
  const file = join(ROOT, 'sites', l.slug, 'brief-de.pdf');
  await pg.pdf({ path: file, format: 'A4' });
  await br.close();
  db.prepare("INSERT INTO mails (lead_id, kind, direction, subject, body, state) VALUES (?, 'brief', 'out', ?, ?, 'entwurf')").run(l.id, `Brief an ${name}`, file);
}

async function main() {
  const cmd = process.argv[2];
  if (cmd === 'draft') await draft();
  else if (cmd === 'followups') followups();
  else if (cmd === 'approve') {
    const id = arg('all') === 'true' ? 'all' : Number(arg('id'));
    console.log(`Freigegeben: ${approve(id, arg('by', config.owner)!)}`);
  } else if (cmd === 'send') {
    const r = await send();
    console.log(`Gesendet: ${r.sent}, übersprungen: ${r.skipped}, heute: ${usedToday(db, 'mail')}/${config.caps.mails}`);
    r.errors.forEach((e) => console.error(e));
  } else if (cmd === 'list') {
    const rows = db.prepare("SELECT m.id, l.slug, m.kind, m.to_address, m.subject FROM mails m JOIN leads l ON l.id = m.lead_id WHERE m.state = 'entwurf' ORDER BY m.id").all();
    console.table(rows);
  } else console.log('Befehle: draft | followups | list | approve --id N | approve --all | send');
}

if (process.argv[1]?.endsWith('outreach.ts')) main();
