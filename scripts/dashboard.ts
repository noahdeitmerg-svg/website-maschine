// Local dashboard: pipeline, costs, revenue, and the approval queue (Phase 1: a human clicks "send").
// Usage: npm run dashboard  -> http://127.0.0.1:4321  (only reachable from this computer)
// On a server: DASHBOARD_HOST=0.0.0.0 + DASHBOARD_PASSWORD (required then; basic auth, put HTTPS in front).
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { timingSafeEqual, createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import { config, ROOT } from './lib/config.ts';
import { openDb, usedToday, setStatus } from './lib/db.ts';
import { approve, rejectDraft, send } from './outreach.ts';
import { block } from './lib/shared.ts';
import { report, recordCost } from './cashflow.ts';
import { escapeHtml as e } from './lib/util.ts';

const db = openDb();
const PORT = Number(process.env.DASHBOARD_PORT ?? 4321);
const HOST = process.env.DASHBOARD_HOST || '127.0.0.1';
const LOCAL = ['127.0.0.1', 'localhost', '::1'].includes(HOST);
const USER = process.env.DASHBOARD_USER || 'team';
const PASSWORD = process.env.DASHBOARD_PASSWORD ?? '';
if (!LOCAL && PASSWORD.length < 12) {
  console.error('DASHBOARD_HOST is public: set DASHBOARD_PASSWORD (min. 12 characters) in .env.');
  process.exit(1);
}
const digest = (v: string) => createHash('sha256').update(v).digest();
function authorized(req: IncomingMessage): boolean {
  if (!PASSWORD) return true;
  const h = req.headers.authorization ?? '';
  if (!h.startsWith('Basic ')) return false;
  const given = Buffer.from(h.slice(6), 'base64').toString('utf8');
  return timingSafeEqual(digest(given), digest(`${USER}:${PASSWORD}`));
}
const PLACES_COST = Number(process.env.PLACES_COST_PER_CALL_USD ?? 0.04);
const STATUSES = ['gefunden', 'analysiert', 'vorschau_gebaut', 'entwurf', 'gesendet', 'geantwortet', 'bezahlt', 'live', 'uebergeben', 'abgemeldet', 'kein_interesse', 'verworfen'];

type Q = Record<string, unknown>;
const all = (sql: string, ...p: (string | number)[]) => db.prepare(sql).all(...p) as Q[];
const one = (sql: string, ...p: (string | number)[]) => db.prepare(sql).get(...p) as Q;

function page(body: string, flash = ''): string {
  return `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Website-Maschine</title><style>
:root{--ink:#1d2a26;--mut:#6b746f;--line:#e4ddd0;--bg:#f7f4ee;--acc:#c8553d;--ok:#2f7d5b}
*{box-sizing:border-box}body{margin:0;font:14px/1.45 system-ui,sans-serif;background:var(--bg);color:var(--ink)}
header{background:var(--ink);color:#fff;padding:14px 24px;display:flex;gap:24px;align-items:center;flex-wrap:wrap}header b{font-size:16px}header a{color:#fff;opacity:.8;text-decoration:none}header a:hover{opacity:1}
main{max-width:1200px;margin:0 auto;padding:24px}h2{margin:32px 0 12px;font-size:18px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.kpi{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px}.kpi b{display:block;font-size:24px}.kpi span{color:var(--mut);font-size:12px}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden}td,th{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{font-size:12px;color:var(--mut);font-weight:600}
.draft{background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:14px;display:grid;grid-template-columns:1fr 160px;gap:16px}
.draft textarea{width:100%;min-height:260px;font:13px/1.45 ui-monospace,monospace;border:1px solid var(--line);border-radius:8px;padding:10px}
.draft input[type=text]{width:100%;padding:6px 8px;border:1px solid var(--line);border-radius:8px;font-weight:600}
.draft img{width:160px;border-radius:10px;border:1px solid var(--line)}
button{border:0;border-radius:999px;padding:8px 14px;font-weight:600;cursor:pointer}.go{background:var(--ok);color:#fff}.no{background:#eee}.acc{background:var(--acc);color:#fff}
.flash{background:#fff3cd;border:1px solid #f0d78a;padding:10px 14px;border-radius:10px}.mut{color:var(--mut)}.pill{display:inline-block;padding:2px 8px;border-radius:99px;background:#eee;font-size:12px}
a{color:var(--acc)}</style>
<header><b>Website-Maschine</b><a href="/">Übersicht</a><a href="/drafts">Freigabe</a><a href="/replies">Antworten</a><a href="/leads">Leads</a><a href="/calls">Ohne E-Mail</a><a href="/cashflow">Cashflow</a><span class="mut" style="margin-left:auto;color:#cfd">${e(config.owner)} · ${e(config.market)} · Versand: ${e(config.mail.sendMode)}</span></header>
<main>${flash ? `<p class="flash">${e(flash)}</p>` : ''}${body}</main></html>`;
}

function overview(): string {
  const counts = Object.fromEntries(all('SELECT status, count(*) n FROM leads GROUP BY status').map((r) => [r.status, r.n]));
  const rev = one("SELECT coalesce(sum(amount_cents),0)/100.0 AS s, count(*) AS n FROM payments") as { s: number; n: number };
  const places = one("SELECT coalesce(sum(count),0) AS n FROM usage WHERE kind = 'places_call' AND day >= date('now','start of month')") as { n: number };
  const waiting = one("SELECT count(*) AS n FROM mails WHERE state = 'entwurf' AND direction = 'out'") as { n: number };
  const questions = one("SELECT count(*) AS n FROM leads WHERE status = 'geantwortet'") as { n: number };
  const kpi = (v: unknown, l: string) => `<div class="kpi"><b>${e(String(v))}</b><span>${e(l)}</span></div>`;
  return `<h2>Heute</h2><div class="grid">
    ${kpi(waiting.n, 'Entwürfe warten auf Freigabe')}${kpi(questions.n, 'Antworten offen')}
    ${kpi(`${usedToday(db, 'mail')}/${config.caps.mails}`, 'Mails heute')}${kpi(`${usedToday(db, 'places_call')}/${config.caps.places}`, 'Places-Abrufe heute')}
    ${kpi(`${usedToday(db, 'preview')}/${config.caps.previews}`, 'Vorschauen heute')}</div>
    <h2>Pipeline</h2><div class="grid">${STATUSES.map((s) => kpi(counts[s] ?? 0, s)).join('')}</div>
    <h2>Geld</h2><div class="grid">${kpi(`${rev.s.toLocaleString('de-DE')} ${config.prices.currency}`, `Umsatz (${rev.n} Zahlungen)`)}
    ${kpi(`~${(places.n * PLACES_COST).toFixed(2)} USD`, 'Places-Kosten diesen Monat (Schätzung)')}${kpi('0 USD', 'Hosting (Cloudflare Pages Free)')}</div>
    <p class="mut">Higgsfield-Credits siehst du direkt bei Higgsfield. Kosten-Deckel stehen in .env.</p>`;
}

function drafts(): string {
  const rows = all(`SELECT m.*, l.slug, l.name, l.status AS lead_status, a.score,
      (SELECT url FROM previews p WHERE p.lead_id = l.id ORDER BY id DESC LIMIT 1) AS preview
    FROM mails m JOIN leads l ON l.id = m.lead_id
    LEFT JOIN analyses a ON a.id = (SELECT id FROM analyses WHERE lead_id = l.id ORDER BY id DESC LIMIT 1)
    WHERE m.state = 'entwurf' AND m.direction = 'out' ORDER BY m.id`);
  const approved = one("SELECT count(*) AS n FROM mails WHERE state = 'freigegeben'") as { n: number };
  const head = `<h2>Freigabe (${rows.length})</h2>
    <form method="post" action="/send" style="margin-bottom:16px"><button class="acc">Freigegebene jetzt senden (${approved.n})</button>
    <span class="mut"> Versand verteilt sich (20–60 s Abstand), Tageslimit ${config.caps.mails}.</span></form>`;
  if (!rows.length) return head + '<p class="mut">Nichts zu tun.</p>';
  return head + rows.map((m) => m.kind === 'brief' ? `<div class="draft"><div><b>Brief (DE) – ${e(String(m.name))}</b><p>PDF: <code>${e(String(m.body))}</code> → drucken &amp; per Post senden.</p>
      <form method="post" action="/letter-sent"><input type="hidden" name="id" value="${m.id}"><button class="go">Als verschickt markieren</button></form></div></div>`
    : `<form class="draft" method="post" action="/approve">
      <div><input type="hidden" name="id" value="${m.id}">
        <p class="mut">${e(String(m.kind))} an <b>${e(String(m.to_address))}</b> · ${e(String(m.name ?? m.slug))} · Score ${e(String(m.score ?? '–'))} ${m.preview ? `· <a href="${e(String(m.preview))}" target="_blank" rel="noopener">Vorschau öffnen</a>` : ''}</p>
        <input type="text" name="subject" value="${e(String(m.subject))}"><p></p>
        <textarea name="body">${e(String(m.body))}</textarea>
        <p><button class="go" name="do" value="approve">Freigeben</button> <button class="no" name="do" value="reject">Verwerfen</button>
        <button class="no" name="do" value="block">Nie anschreiben (Sperrliste)</button></p></div>
      <div>${m.kind === 'erstmail' ? `<img src="/shot/${e(String(m.slug))}" alt="Vorschau">` : ''}</div></form>`).join('');
}

function replies(): string {
  const rows = all(`SELECT m.*, l.slug, l.name FROM mails m JOIN leads l ON l.id = m.lead_id WHERE m.direction = 'in' ORDER BY m.id DESC LIMIT 100`);
  return `<h2>Antworten</h2><p class="mut">„frage“ = du antwortest selbst (im Postfach). „ja“ = Antwort-Entwurf mit Zahlungslinks liegt in der Freigabe.</p>
    <table><tr><th>Datum</th><th>Betrieb</th><th>Art</th><th>Text</th><th></th></tr>${rows.map((r) => `<tr><td>${e(String(r.created_at))}</td><td>${e(String(r.name ?? r.slug))}</td>
    <td><span class="pill">${e(String(r.classification))}</span></td><td>${e(String(r.body).slice(0, 400))}</td>
    <td><form method="post" action="/reclass"><input type="hidden" name="id" value="${r.id}"><select name="k">${['ja', 'frage', 'nein', 'abmelden'].map((k) => `<option ${k === r.classification ? 'selected' : ''}>${k}</option>`).join('')}</select><button class="no">ändern</button></form></td></tr>`).join('')}</table>`;
}

function leads(): string {
  const rows = all(`SELECT l.*, a.score, (SELECT url FROM previews p WHERE p.lead_id = l.id AND deleted_at IS NULL ORDER BY id DESC LIMIT 1) AS preview
    FROM leads l LEFT JOIN analyses a ON a.id = (SELECT id FROM analyses WHERE lead_id = l.id ORDER BY id DESC LIMIT 1) ORDER BY l.updated_at DESC LIMIT 500`);
  return `<h2>Leads (${rows.length})</h2><table><tr><th>Betrieb</th><th>Status</th><th>Score</th><th>Website</th><th>E-Mail</th><th>Vorschau</th><th>Owner</th></tr>
    ${rows.map((r) => `<tr><td>${e(String(r.name ?? r.slug))}</td><td><span class="pill">${e(String(r.status))}</span></td><td>${e(String(r.score ?? '–'))}</td>
    <td>${r.website ? `<a href="${e(String(r.website))}" target="_blank" rel="noopener">${e(String(r.website_kind))}</a>` : 'keine'}</td><td>${e(String(r.contact_email ?? '–'))}</td>
    <td>${r.preview ? `<a href="${e(String(r.preview))}" target="_blank" rel="noopener">öffnen</a>` : '–'}</td><td>${e(String(r.owner))}</td></tr>`).join('')}</table>`;
}

function cashflow(): string {
  const rows = all('SELECT day, kind, market, channel, amount_cents, currency, note FROM ledger ORDER BY id DESC LIMIT 100');
  return `<h2>Cashflow</h2><pre style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px;font:13px/1.6 ui-monospace,monospace;white-space:pre-wrap">${e(report(db, 30))}</pre>
  <h2>Buchungen</h2><table><tr><th>Tag</th><th>Art</th><th>Markt</th><th>Kanal</th><th>Betrag</th><th>Notiz</th></tr>${rows.map((r) => `<tr><td>${e(String(r.day))}</td><td>${r.kind === 'cost' ? 'Ausgabe' : 'Einnahme'}</td><td>${e(String(r.market))}</td><td>${e(String(r.channel ?? ''))}</td><td>${(Number(r.amount_cents) / 100).toFixed(2)} ${e(String(r.currency))}</td><td>${e(String(r.note ?? ''))}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Noch keine Buchungen.</td></tr>'}</table>
  <p class="mut">Andere Ausgaben buchen: <code>npm run cashflow -- spend --market DE --channel ads --eur 12.50 --note "Google Ads"</code></p>`;
}

function calls(): string {
  const rows = all(`SELECT l.*, (SELECT url FROM previews p WHERE p.lead_id = l.id AND deleted_at IS NULL ORDER BY id DESC LIMIT 1) AS preview
    FROM leads l WHERE l.contact_email IS NULL AND l.status = 'vorschau_gebaut' AND l.owner = ?`, config.owner);
  return `<h2>Ohne E-Mail (${rows.length})</h2><p class="mut">Keine öffentliche E-Mail gefunden – wir raten keine Adressen. Möglich: persönlich vorbeigehen und die Vorschau am Handy zeigen, oder anrufen. WhatsApp nur, wenn der Betrieb selbst zuerst schreibt (Opt-in).</p>
    <table><tr><th>Betrieb</th><th>Telefon</th><th>Adresse</th><th>Vorschau</th><th></th></tr>${rows.map((r) => `<tr><td>${e(String(r.name ?? r.slug))}</td><td>${e(String(r.phone ?? '–'))}</td><td>${e(String(r.address ?? '–'))}</td>
    <td>${r.preview ? `<a href="${e(String(r.preview))}" target="_blank" rel="noopener">öffnen</a>` : '–'}</td>
    <td><form method="post" action="/contacted"><input type="hidden" name="id" value="${r.id}"><button class="no">kontaktiert</button></form></td></tr>`).join('')}</table>`;
}

async function body(req: IncomingMessage): Promise<URLSearchParams> {
  let s = '';
  for await (const c of req) s += c;
  return new URLSearchParams(s);
}

function redirect(res: ServerResponse, to: string, flash?: string) {
  res.writeHead(303, { Location: flash ? `${to}?f=${encodeURIComponent(flash)}` : to }).end();
}

createServer(async (req, res) => {
  try {
    if (!authorized(req)) return res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Website-Maschine", charset="UTF-8"' }).end('login required');
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
    if (req.method === 'POST') {
      // only accept form posts from this dashboard itself (http locally, https behind a proxy)
      const origin = req.headers.origin ?? '';
      let originHost = '';
      try { originHost = origin ? new URL(origin).host : ''; } catch { originHost = 'invalid'; }
      if (origin && originHost !== req.headers.host) return res.writeHead(403).end('forbidden');
      const f = await body(req);
      const id = Number(f.get('id'));
      if (url.pathname === '/approve') {
        const d = f.get('do');
        if (d === 'reject') { rejectDraft(id); return redirect(res, '/drafts', 'Verworfen.'); }
        if (d === 'block') {
          const m = one('SELECT to_address, lead_id FROM mails WHERE id = ?', id) as { to_address: string; lead_id: number };
          block(db, m.to_address, 'manuell gesperrt'); rejectDraft(id); setStatus(db, m.lead_id, 'kein_interesse');
          return redirect(res, '/drafts', 'Gesperrt.');
        }
        db.prepare("UPDATE mails SET subject = ?, body = ? WHERE id = ? AND state = 'entwurf'").run(f.get('subject') ?? '', f.get('body') ?? '', id);
        const m = one('SELECT body FROM mails WHERE id = ?', id) as { body: string };
        const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#222">${m.body.split('\n').map((l) => l ? `<div>${e(l).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</div>` : '<br>').join('\n')}</div>`;
        db.prepare('UPDATE mails SET html = ? WHERE id = ?').run(html, id);
        approve(id, config.owner);
        return redirect(res, '/drafts', 'Freigegeben.');
      }
      if (url.pathname === '/send') {
        const r = await send();
        return redirect(res, '/drafts', `Gesendet: ${r.sent}, übersprungen: ${r.skipped}${r.errors.length ? ' · Fehler: ' + r.errors.join(' | ') : ''}`);
      }
      if (url.pathname === '/letter-sent') {
        const m = one('SELECT lead_id FROM mails WHERE id = ?', id) as { lead_id: number };
        db.prepare("UPDATE mails SET state = 'gesendet', sent_at = datetime('now'), approved_by = ? WHERE id = ?").run(config.owner, id);
        setStatus(db, m.lead_id, 'gesendet');
        recordCost(db, 'DE', 'brief', config.budget.letterCostEur, 'Druck + Porto', `letter-${id}`);
        return redirect(res, '/drafts', 'Brief als verschickt markiert, Kosten gebucht.');
      }
      if (url.pathname === '/reclass') {
        const k = f.get('k') ?? 'frage';
        const m = one('SELECT lead_id, to_address FROM mails WHERE id = ?', id) as { lead_id: number; to_address: string };
        db.prepare('UPDATE mails SET classification = ? WHERE id = ?').run(k, id);
        if (k === 'abmelden' || k === 'nein') { block(db, m.to_address, k); setStatus(db, m.lead_id, k === 'nein' ? 'kein_interesse' : 'abgemeldet'); }
        return redirect(res, '/replies', 'Geändert.');
      }
      if (url.pathname === '/contacted') { setStatus(db, id, 'gesendet'); return redirect(res, '/calls', 'Markiert.'); }
      return res.writeHead(404).end();
    }
    if (url.pathname.startsWith('/shot/')) {
      const slug = normalize(url.pathname.slice(6)).replace(/[^a-z0-9-]/g, '');
      const img = await readFile(join(ROOT, 'sites', slug, 'preview-mobile.png')).catch(() => null);
      return img ? res.writeHead(200, { 'Content-Type': 'image/png' }).end(img) : res.writeHead(404).end();
    }
    const views: Record<string, () => string> = { '/': overview, '/drafts': drafts, '/replies': replies, '/leads': leads, '/calls': calls, '/cashflow': cashflow };
    const view = views[url.pathname];
    if (!view) return res.writeHead(404).end('not found');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page(view(), url.searchParams.get('f') ?? ''));
  } catch (err) {
    console.error(err);
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(LOCAL ? String((err as Error).stack) : 'Fehler – siehe Server-Log');
  }
}).listen(PORT, HOST, () => console.log(`Dashboard: http://${HOST}:${PORT}${PASSWORD ? ' (Login aktiv)' : ''}`));
