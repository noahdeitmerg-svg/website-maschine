// "Vitrine Zentrale" – the control centre: city search, live status of every background step, review with
// change requests, approval queue (Phase 1: a human clicks "send"), costs, revenue and a setup checklist.
// Usage: npm run dashboard  -> http://127.0.0.1:4321  (only reachable from this computer)
// On a server: DASHBOARD_HOST=0.0.0.0 + DASHBOARD_PASSWORD (required then; basic auth, put HTTPS in front).
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { timingSafeEqual, createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { config, ROOT } from './lib/config.ts';
import { openDb, usedToday, setStatus, getLead, useQuota, QuotaError, type Lead } from './lib/db.ts';
import { approve, rejectDraft, send, draft } from './outreach.ts';
import { searchText, storePlaces } from './places.ts';
import type { Finding } from './lib/score.ts';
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
const FONT = join(ROOT, 'node_modules', '@fontsource-variable', 'hanken-grotesk', 'files', 'hanken-grotesk-latin-wght-normal.woff2');

type Q = Record<string, unknown>;
const all = (sql: string, ...p: (string | number)[]) => db.prepare(sql).all(...p) as Q[];
const one = (sql: string, ...p: (string | number)[]) => db.prepare(sql).get(...p) as Q;

// ---------- background jobs: every pipeline step runs here and shows its status on every page ----------
const STEP_TIMEOUT_MIN = Number(process.env.JOB_STEP_TIMEOUT_MIN ?? 10);
type Step = { label: string; script: string; args: string[]; optional?: boolean; saveTo?: string; state: 'wartet' | 'läuft' | 'fertig' | 'fehler' };
type Job = { label: string; steps: Step[]; log: string; running: boolean; ok: boolean };
const jobs = new Map<string, Job>();
let chain: Promise<void> = Promise.resolve();
const step = (label: string, script: string, args: string[] = [], extra: Partial<Step> = {}): Step => ({ label, script, args, state: 'wartet', ...extra });

/** Runs pipeline scripts one after another (one job at a time: Lighthouse is heavy). */
function runJob(key: string, label: string, steps: Step[]): void {
  const job: Job = { label, steps, log: '', running: true, ok: true };
  jobs.set(key, job);
  chain = chain.then(async () => {
    for (const s of steps) {
      s.state = 'läuft';
      let out = '';
      const code = await new Promise<number>((resolve) => {
        const c = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(ROOT, 'scripts', s.script), ...s.args], { cwd: ROOT, env: process.env });
        const take = (d: Buffer) => { out += d; job.log += d; };
        c.stdout.on('data', take);
        c.stderr.on('data', take);
        // a hung Lighthouse/Chromium must not block every later job
        const timer = setTimeout(() => { job.log += `\nAbgebrochen: ${s.label} lief länger als ${STEP_TIMEOUT_MIN} Minuten.\n`; c.kill(); }, STEP_TIMEOUT_MIN * 60e3);
        c.on('close', (n) => { clearTimeout(timer); resolve(n ?? 1); });
        c.on('error', (err) => { clearTimeout(timer); job.log += String(err); resolve(1); });
      });
      if (s.saveTo) try { writeFileSync(s.saveTo, out); } catch { /* folder missing: the step before failed */ }
      s.state = code === 0 ? 'fertig' : 'fehler';
      if (code !== 0 && !s.optional) { job.ok = false; break; }
    }
    job.running = false;
  });
}
const deployArgs = () => config.cloudflare.token ? [] : process.env.PREVIEW_FAKE_DEPLOY ? ['--fake-deploy'] : ['--no-deploy'];
const buildSteps = (l: Lead): Step[] => [
  step('Texte und Daten zusammenstellen', 'brief.ts', ['--slug', l.slug]),
  step('Fakten gegenprüfen', 'factcheck.ts', ['--slug', l.slug], { optional: true, saveTo: join(ROOT, 'sites', l.slug, 'factcheck.txt') }),
  step('Website bauen, Tempo und Links messen', 'preview.ts', ['--slug', l.slug, ...deployArgs()]),
];
const MARK = { wartet: '○', läuft: '◐', fertig: '✓', fehler: '✗' } as const;
function bar(done: number, total: number): string {
  return `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${total ? Math.round((done / total) * 100) : 0}%"></i></div>`;
}
function jobPanel(): string {
  const active = [...jobs.values()].filter((j) => j.running);
  if (!active.length) return '';
  return `<section class="jobs"><h2>Läuft gerade</h2>${active.map((j) => {
    const done = j.steps.filter((s) => s.state === 'fertig' || s.state === 'fehler').length;
    return `<div class="job"><div class="jhead"><b>${e(j.label)}</b><span>${done} von ${j.steps.length} Schritten</span></div>${bar(done, j.steps.length)}
      <ul>${j.steps.map((s) => `<li class="${s.state}"><span>${MARK[s.state]}</span>${e(s.label)}</li>`).join('')}</ul></div>`;
  }).join('')}</section>`;
}

// ---------- lead pipeline as a status bar ----------
const PIPE: [string, string][] = [['gefunden', 'Gefunden'], ['analysiert', 'Geprüft'], ['vorschau_gebaut', 'Gebaut'], ['entwurf', 'Angebot liegt bereit'],
  ['gesendet', 'Verschickt'], ['geantwortet', 'Antwort da'], ['bezahlt', 'Bezahlt'], ['live', 'Online']];
const EXIT: Record<string, string> = { verworfen: 'Website ist gut genug, übersprungen', abgemeldet: 'Abgemeldet, wird nie wieder angeschrieben', kein_interesse: 'Kein Interesse', uebergeben: 'Übergeben' };
function pipe(status: string, built: boolean): string {
  if (EXIT[status]) return `<p class="mut">${e(EXIT[status])}</p>`;
  let i = PIPE.findIndex(([k]) => k === status);
  if (status === 'analysiert' && built) i = 2;
  return `<div class="pipe" aria-label="Schritt ${i + 1} von ${PIPE.length}: ${e(PIPE[i]?.[1] ?? status)}">${PIPE.map((_, n) => `<i class="${n <= i ? 'on' : ''}"></i>`).join('')}</div>
    <p class="mut step">Schritt ${i + 1} von ${PIPE.length}: ${e(PIPE[i]?.[1] ?? status)}</p>`;
}

const NAV: [string, string][] = [['/suche', 'Neu suchen'], ['/', 'Übersicht'], ['/drafts', 'Freigabe'], ['/replies', 'Antworten'], ['/leads', 'Läden'], ['/calls', 'Ohne E-Mail'], ['/cashflow', 'Geld'], ['/einrichtung', 'Einrichtung']];
function page(body: string, flash = '', path = ''): string {
  const panel = jobPanel();
  return `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vitrine Zentrale</title><style>
@font-face{font-family:HG;font-weight:100 900;font-display:swap;src:url(/font.woff2) format('woff2')}
:root{--bg:#0e1712;--card:#17241c;--deep:#0a110d;--line:rgba(233,240,230,.16);--ink:#eef3ea;--mut:#a9b8ad;--acc:#f0c22b;--acc-ink:#201a00;--ok:#3d9a72;--bad:#e2725b}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 HG,system-ui,sans-serif;background:var(--bg);color:var(--ink)}
header{background:var(--deep);border-bottom:1px solid var(--line);padding:14px 24px;display:flex;gap:6px 20px;align-items:center;flex-wrap:wrap}header b{font-size:18px;font-weight:800;margin-right:8px}
header a{color:var(--mut);text-decoration:none;font-weight:600;padding:4px 0;border-bottom:2px solid transparent}header a:hover{color:var(--ink)}header a[aria-current]{color:var(--ink);border-color:var(--acc)}
header .who{margin-left:auto;color:var(--mut);font-size:13px}
main{max-width:1200px;margin:0 auto;padding:24px}h2{margin:32px 0 12px;font-size:20px;font-weight:800;letter-spacing:-.01em}main>h2:first-child,main>.flash+h2{margin-top:8px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}.kpi{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px}.kpi b{display:block;font-size:26px;font-weight:800;font-variant-numeric:tabular-nums}.kpi span{color:var(--mut);font-size:13px}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden}td,th{padding:9px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{font-size:13px;color:var(--mut);font-weight:600}
.draft{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin-bottom:14px;display:grid;grid-template-columns:1fr 160px;gap:16px}
textarea,input[type=text],select{background:var(--deep);color:var(--ink);border:1px solid var(--line);border-radius:10px;font:inherit}
.draft textarea{width:100%;min-height:260px;font:13px/1.45 ui-monospace,monospace;padding:10px}.draft input[type=text]{width:100%;padding:8px 10px;font-weight:600}
.draft img{width:160px;border-radius:10px;border:1px solid var(--line)}
button{border:0;border-radius:999px;padding:9px 16px;font:inherit;font-weight:700;cursor:pointer}.go{background:var(--ok);color:#fff}.no{background:rgba(233,240,230,.12);color:var(--ink)}.acc{background:var(--acc);color:var(--acc-ink)}
button:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.flash{background:rgba(240,194,43,.12);border:1px solid rgba(240,194,43,.5);padding:10px 14px;border-radius:12px}.mut{color:var(--mut)}.pill{display:inline-block;padding:2px 10px;border-radius:99px;background:rgba(233,240,230,.12);font-size:13px}
a{color:var(--acc)}code{color:var(--mut)}pre{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;font:13px/1.6 ui-monospace,monospace;white-space:pre-wrap}
.search{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;display:grid;gap:14px;max-width:720px}
.search label.t{font-weight:700;display:grid;gap:6px}.search input[type=text]{font-size:20px;font-weight:700;padding:11px 14px;border:2px solid var(--ok)}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chips input{position:absolute;opacity:0}.chips span{display:inline-block;padding:8px 15px;border:2px solid var(--line);border-radius:999px;font-weight:600;cursor:pointer}
.chips input:checked+span{background:var(--acc);border-color:var(--acc);color:var(--acc-ink)}.chips input:focus-visible+span{outline:2px solid var(--ink)}
.bar{height:10px;border-radius:5px;background:rgba(233,240,230,.12);overflow:hidden}.bar i{display:block;height:100%;background:var(--ok);border-radius:5px}
.jobs{margin-bottom:8px}.jobs h2{margin-top:0}.job{background:var(--card);border:1px solid rgba(240,194,43,.5);border-radius:14px;padding:16px;margin-bottom:10px}.jhead{display:flex;justify-content:space-between;gap:12px;margin-bottom:10px}.jhead span{color:var(--mut)}
.job ul{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:4px}.job li{display:flex;gap:10px;color:var(--mut)}.job li span{width:18px;text-align:center}.job li.läuft{color:var(--ink);font-weight:700}.job li.fertig span{color:var(--ok)}.job li.fehler,.job li.fehler span{color:var(--bad)}
.shops{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px}.shop{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;display:grid;gap:8px;align-content:start}
.shop header{all:unset;display:flex;justify-content:space-between;gap:12px;align-items:baseline}.shop header b{font-size:18px}.pts{font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}.shop p{margin:0}
.pipe{display:grid;grid-template-columns:repeat(8,1fr);gap:4px}.pipe i{height:8px;border-radius:4px;background:rgba(233,240,230,.12)}.pipe i.on{background:var(--acc)}.step{font-size:13px;margin:0}
.review{display:grid;grid-template-columns:minmax(260px,390px) 1fr;gap:24px;align-items:start}.phone{max-height:720px;overflow:auto;border:8px solid #000;border-radius:28px;background:#fff}.phone img{width:100%;display:block}
.review textarea{width:100%;padding:10px}.review label.t{display:grid;gap:6px}@media(max-width:760px){.review{grid-template-columns:1fr}.draft{grid-template-columns:1fr}}
.thumb{width:110px;border-radius:8px;border:1px solid var(--line);display:block}details pre{font-size:12px;max-width:520px}
.setup{list-style:none;padding:0;margin:0;display:grid;gap:10px;max-width:760px}.setup li{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;display:grid;grid-template-columns:34px 1fr;gap:4px 12px}
.setup .box{grid-row:span 2;width:30px;height:30px;border-radius:8px;border:2px solid var(--mut);display:grid;place-items:center;font-weight:800}.setup .ok .box{background:var(--ok);border-color:var(--ok);color:#fff}.setup b{font-size:16px}.setup span{color:var(--mut)}
</style>
<header><b>Vitrine Zentrale</b>${NAV.map(([h, l]) => `<a href="${h}"${h === path ? ' aria-current="page"' : ''}>${l}</a>`).join('')}<span class="who">${e(config.owner)} · Versand: ${config.mail.sendMode === 'auto' ? 'automatisch' : 'nach Freigabe'}</span></header>
<main>${panel ? '<meta http-equiv="refresh" content="4">' : ''}${flash ? `<p class="flash">${e(flash)}</p>` : ''}${panel}${body}</main></html>`;
}

function overview(): string {
  const counts = Object.fromEntries(all('SELECT status, count(*) n FROM leads GROUP BY status').map((r) => [String(r.status), Number(r.n)])) as Record<string, number>;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const rev = one("SELECT coalesce(sum(amount_cents),0)/100.0 AS s, count(*) AS n FROM payments") as { s: number; n: number };
  const places = one("SELECT coalesce(sum(count),0) AS n FROM usage WHERE kind = 'places_call' AND day >= date('now','start of month')") as { n: number };
  const waiting = one("SELECT count(*) AS n FROM mails WHERE state = 'entwurf' AND direction = 'out'") as { n: number };
  const questions = one("SELECT count(*) AS n FROM leads WHERE status = 'geantwortet'") as { n: number };
  const kpi = (v: unknown, l: string) => `<div class="kpi"><b>${e(String(v))}</b><span>${e(l)}</span></div>`;
  const cap = (kind: string, max: number, l: string) => { const u = usedToday(db, kind); return `<div class="kpi"><b>${u} von ${max}</b><span>${e(l)}</span><div style="margin-top:8px">${bar(u, max)}</div></div>`; };
  return `<h2>Heute</h2><div class="grid">
    ${kpi(waiting.n, 'Entwürfe warten auf Freigabe')}${kpi(questions.n, 'Antworten offen')}
    ${cap('mail', config.caps.mails, 'Mails heute')}${cap('places_call', config.caps.places, 'Google-Abrufe heute')}${cap('preview', config.caps.previews, 'Vorschauen heute')}</div>
    <form method="post" action="/run-daily" style="margin-top:14px"><button class="go">Tageslauf jetzt starten</button>
    <span class="mut"> Sucht, prüft, baut und legt Entwürfe an. Verschickt wird nur, was freigegeben ist.</span></form>
    <h2>Wo stehen die Läden (${total})</h2><table>${[...PIPE, ...Object.entries(EXIT)].map(([k, l]) => `<tr><td style="width:38%">${e(l)}</td><td style="width:60px"><b>${counts[k] ?? 0}</b></td><td>${bar(counts[k] ?? 0, Math.max(total, 1))}</td></tr>`).join('')}</table>
    <h2>Geld</h2><div class="grid">${kpi(`${rev.s.toLocaleString('de-DE')} ${config.prices.currency}`, `Umsatz (${rev.n} Zahlungen)`)}
    ${kpi(`~${(places.n * PLACES_COST).toFixed(2)} USD`, 'Google-Kosten diesen Monat (Schätzung)')}${kpi('0 USD', 'Hosting (Cloudflare Pages Free)')}</div>`;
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
  return head + rows.map((m) => m.kind === 'brief' ? `<div class="draft"><div><b>Brief – ${e(String(m.name))}</b><p><a href="/letter/${m.id}" target="_blank" rel="noopener">Brief als PDF öffnen</a>, drucken und per Post senden.</p>
      <form method="post" action="/letter-sent"><input type="hidden" name="id" value="${m.id}"><button class="go">Als verschickt markieren</button></form></div>
      <div><img src="/shot/${e(String(m.slug))}" alt="Vorschau"></div></div>`
    : `<form class="draft" method="post" action="/approve">
      <div><input type="hidden" name="id" value="${m.id}">
        <p class="mut">${e(String(m.kind))} an <b>${e(String(m.to_address))}</b> · ${e(String(m.name ?? m.slug))} · ${e(String(m.score ?? '–'))} Punkte ${m.preview ? `· <a href="${e(String(m.preview))}" target="_blank" rel="noopener">Vorschau öffnen</a>` : ''}</p>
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
    <td><form method="post" action="/reclass"><input type="hidden" name="id" value="${r.id}"><select name="k">${['ja', 'frage', 'nein', 'abmelden'].map((k) => `<option ${k === r.classification ? 'selected' : ''}>${k}</option>`).join('')}</select> <button class="no">ändern</button></form></td></tr>`).join('') || '<tr><td colspan="5" class="mut">Noch keine Antworten.</td></tr>'}</table>`;
}

function leads(): string {
  const rows = all(`SELECT l.*, a.score, (SELECT count(*) FROM previews p WHERE p.lead_id = l.id AND deleted_at IS NULL) AS built
    FROM leads l LEFT JOIN analyses a ON a.id = (SELECT id FROM analyses WHERE lead_id = l.id ORDER BY id DESC LIMIT 1) ORDER BY l.updated_at DESC LIMIT 500`);
  return `<h2>Läden (${rows.length})</h2><table><tr><th>Betrieb</th><th style="width:34%">Stand</th><th>Punkte</th><th>Website</th><th>E-Mail</th><th></th></tr>
    ${rows.map((r) => `<tr><td>${e(String(r.name ?? r.slug))}<br><span class="mut">${e(String(r.owner))}</span></td><td>${pipe(String(r.status), Number(r.built) > 0)}</td><td>${e(String(r.score ?? '–'))}</td>
    <td>${r.website ? `<a href="${e(String(r.website))}" target="_blank" rel="noopener">${r.website_kind === 'social' ? 'nur Social Media' : 'eigene'}</a>` : 'keine'}</td><td>${e(String(r.contact_email ?? '–'))}</td>
    <td>${Number(r.built) > 0 && r.owner === config.owner ? `<a href="/pruefen?id=${r.id}">prüfen</a>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Noch keine Läden. Starte mit „Neu suchen“.</td></tr>'}</table>`;
}

// ---------- city search: type a city, pick a branch, see the shops, build a site, hand in an offer ----------
const BRANCHES: { key: string; label: string; type?: string }[] = [
  { key: 'cafe', label: 'Cafés', type: 'cafe' }, { key: 'restaurant', label: 'Restaurants', type: 'restaurant' },
  { key: 'bakery', label: 'Bäckereien', type: 'bakery' }, { key: 'hair_salon', label: 'Friseure', type: 'hair_salon' },
  { key: 'electrician', label: 'Handwerker' }, { key: 'car_repair', label: 'Werkstätten', type: 'car_repair' },
  { key: 'doctor', label: 'Praxen' }, { key: 'store', label: 'Läden', type: 'store' },
];
const placesReady = () => Boolean(config.placesKey || process.env.PLACES_FIXTURE);

function suche(url: URL): string {
  const city = url.searchParams.get('city') ?? '';
  const pre = url.searchParams.get('branch') ?? BRANCHES[0].key;
  const form = `<h2>Neu suchen</h2>
    <form class="search" method="post" action="/search">
      <label class="t">Stadt<input type="text" name="city" required maxlength="80" placeholder="z. B. Siegen" autocomplete="off" value="${e(city)}"></label>
      <div><b>Was suchst du?</b><div class="chips" style="margin-top:8px">${BRANCHES.map((b) => `<label><input type="radio" name="branch" value="${b.key}" ${b.key === pre ? 'checked' : ''}><span>${e(b.label)}</span></label>`).join('')}</div></div>
      <div><button class="acc">Suchen</button> <span class="mut">Ein Abruf bei Google, höchstens 10 neue Läden pro Suche.</span></div>
      ${placesReady() ? '' : '<p class="flash" style="margin:0">Der Google-Places-Schlüssel fehlt noch. Siehe <a href="/einrichtung">Einrichtung</a>.</p>'}
    </form>`;
  const recent = all('SELECT s.*, (SELECT count(*) FROM search_leads x WHERE x.search_id = s.id) AS n FROM searches s WHERE s.owner = ? ORDER BY s.id DESC LIMIT 8', config.owner);
  const list = recent.length ? `<h2>Letzte Suchen</h2><p>${recent.map((r) => `<a href="/suche?s=${r.id}">${e(String(r.category))} in ${e(String(r.city))} (${r.n})</a>`).join(' · ')}</p>` : '';
  const sid = Number(url.searchParams.get('s'));
  const s = sid ? one('SELECT * FROM searches WHERE id = ? AND owner = ?', sid, config.owner) : undefined;
  if (!s) return form + list;
  const rows = all(`SELECT l.*, a.score, a.findings, (SELECT count(*) FROM previews p WHERE p.lead_id = l.id AND deleted_at IS NULL) AS built
    FROM search_leads x JOIN leads l ON l.id = x.lead_id
    LEFT JOIN analyses a ON a.id = (SELECT id FROM analyses WHERE lead_id = l.id ORDER BY id DESC LIMIT 1)
    WHERE x.search_id = ? ORDER BY a.score DESC, l.id`, sid);
  const searching = jobs.get(`search-${sid}`)?.running ?? false;
  const cards = rows.map((r) => {
    const job = jobs.get(`lead-${r.id}`);
    const rawFile = join(ROOT, 'sites', String(r.slug), 'research-raw.json');
    let socials: string[] = [];
    try { if (existsSync(rawFile)) socials = (JSON.parse(readFileSync(rawFile, 'utf8')) as { socials?: string[] }).socials ?? []; } catch { /* unreadable: show none */ }
    const nets = [...new Set(socials.map((u) => /instagram/.test(u) ? 'Instagram' : /facebook|fb\.com/.test(u) ? 'Facebook' : /tiktok/.test(u) ? 'TikTok' : /wa\.me|whatsapp/.test(u) ? 'WhatsApp' : '').filter(Boolean))];
    const online = [r.website ? `<a href="${e(String(r.website))}" target="_blank" rel="noopener">${r.website_kind === 'social' ? 'nur Social Media' : 'eigene Website'}</a>` : 'keine Website',
      r.rating_count ? `${e(String(r.rating_count))} Bewertungen` : '', ...nets].filter(Boolean).join(' · ');
    const findings = r.findings ? (JSON.parse(String(r.findings)) as Finding[]).slice(0, 2).map((f) => e(f.de)).join(' · ') : '';
    const st = String(r.status);
    const built = Number(r.built) > 0;
    const post = (action: string, label: string, cls: string) => `<form method="post" action="${action}"><input type="hidden" name="id" value="${r.id}"><input type="hidden" name="s" value="${sid}"><button class="${cls}">${label}</button></form>`;
    let action = '';
    if (job?.running) action = `<span class="pill">${e(job.label)} …</span>`;
    else if (st === 'gefunden') action = searching ? '<span class="pill">wird geprüft …</span>' : post('/analyse-lead', 'Prüfen', 'no');
    else if (st === 'analysiert' && !built) action = post('/build', 'Website bauen', 'go');
    else if (built) action = `<a href="/pruefen?id=${r.id}&amp;s=${sid}" style="display:flex;gap:12px;align-items:center;font-weight:700"><img class="thumb" src="/shot/${e(String(r.slug))}" alt="">Ansehen und prüfen</a>`;
    if (job && !job.running && (!job.ok || (st === 'analysiert' && !built))) {
      const why = /Qualitäts-Check nicht bestanden[^\n]*/.exec(job.log)?.[0];
      action += `<p class="flash">${why ? `${e(why)}. Die Seite geht so nicht raus. Das Tempo schwankt, wenn der Rechner gerade viel zu tun hat: einfach noch einmal bauen.` : 'Das hat nicht geklappt.'}</p><details><summary>Protokoll</summary><pre>${e(job.log.slice(-3000))}</pre></details>`;
    }
    return `<article class="shop"><header><b>${e(String(r.name ?? r.slug))}</b>${r.score == null ? '' : `<span class="pts">${e(String(r.score))} Punkte</span>`}</header>
      <p class="mut">${e(String(r.address ?? ''))}</p><p>${online}</p>${findings ? `<p class="mut">${findings}</p>` : ''}${pipe(st, built)}${action}</article>`;
  }).join('');
  return `${form}<h2>${e(String(s.category))} in ${e(String(s.city))} (${rows.length})</h2>
    <p class="mut">Punkte zeigen den Bedarf: ab ${config.minScore} lohnt sich eine neue Website.</p>
    <div class="shops">${cards || '<p class="mut">Keine Läden gefunden, die noch frei sind.</p>'}</div>${list}`;
}

/** Review one built preview: look at it, note change requests / customer wishes, then hand in the offer. */
function pruefen(url: URL): string {
  const id = Number(url.searchParams.get('id'));
  const sid = Number(url.searchParams.get('s')) || '';
  const l = one(`SELECT l.*, (SELECT url FROM previews p WHERE p.lead_id = l.id AND deleted_at IS NULL ORDER BY id DESC LIMIT 1) AS preview,
      (SELECT lighthouse_mobile FROM previews p WHERE p.lead_id = l.id AND deleted_at IS NULL ORDER BY id DESC LIMIT 1) AS perf,
      (SELECT count(*) FROM previews p WHERE p.lead_id = l.id AND deleted_at IS NULL) AS built
    FROM leads l WHERE l.id = ? AND l.owner = ?`, id, config.owner);
  if (!l) return '<p class="mut">Laden nicht gefunden.</p>';
  const hidden = `<input type="hidden" name="id" value="${id}"><input type="hidden" name="s" value="${sid}">`;
  const canOffer = l.status === 'vorschau_gebaut' && l.preview;
  const fcFile = join(ROOT, 'sites', String(l.slug), 'factcheck.txt');
  const fc = existsSync(fcFile) ? readFileSync(fcFile, 'utf8').trim() : '';
  const facts = !fc ? '' : fc.startsWith('✓') ? '<p><b style="color:var(--ok)">✓ Fakten belegt:</b> Telefon, Adresse, Zeiten und Preise stehen so auf der Website des Ladens.</p>'
    : `<div class="flash"><b>Fakten bitte ansehen, bevor das Angebot rausgeht:</b><br>${e(fc).replace(/\n/g, '<br>')}</div>`;
  return `<p><a href="${sid ? `/suche?s=${sid}` : '/leads'}">zurück zur Liste</a></p><h2>${e(String(l.name ?? l.slug))} prüfen</h2>
    <div class="review"><div class="phone"><img src="/shot/${e(String(l.slug))}?full=1&amp;t=${Date.now()}" alt="Vorschau der neuen Website"></div>
    <form method="post" action="/wishes">${hidden}
      ${pipe(String(l.status), Number(l.built) > 0)}
      <p class="mut">${l.perf == null ? '' : `Tempo ${e(String(l.perf))} von 100 · `}${l.preview ? `<a href="${e(String(l.preview))}" target="_blank" rel="noopener">Vorschau im Browser öffnen</a>` : 'Nur lokal gebaut, noch nicht online.'}</p>
      ${facts}
      <label class="t"><b>Was soll noch geändert werden? Kundenwünsche</b>
      <textarea name="notes" rows="7" placeholder="z. B. anderes Titelbild, Öffnungszeiten am Samstag ergänzen, Farbe dunkler">${e(String(l.notes ?? ''))}</textarea></label>
      <p><button class="no" name="do" value="save">Wünsche speichern</button> <button class="no" name="do" value="rebuild">Speichern und neu bauen</button></p>
      <p class="mut">Die Wünsche werden beim Laden gespeichert. Texte und Bilder passt Claude beim nächsten Durchlauf danach an.</p>
      ${canOffer ? '<p><button class="acc" name="do" value="offer">Fertig, Angebot abgeben</button></p><p class="mut">Das Angebot wird nur als Entwurf angelegt. Raus geht es erst nach deiner Freigabe.</p>'
        : l.status === 'analysiert' ? '<p class="flash">Für ein Angebot muss die Vorschau online sein. Dafür fehlt der Cloudflare-Zugang, siehe <a href="/einrichtung">Einrichtung</a>.</p>' : '<p class="mut">Das Angebot ist schon angelegt, siehe <a href="/drafts">Freigabe</a>.</p>'}
    </form></div>`;
}

function cashflow(): string {
  const rows = all('SELECT day, kind, market, channel, amount_cents, currency, note FROM ledger ORDER BY id DESC LIMIT 100');
  return `<h2>Geld</h2><pre>${e(report(db, 30))}</pre>
  <h2>Andere Ausgabe buchen</h2><form method="post" action="/spend" class="search" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));max-width:none;align-items:end">
    <label class="t">Land<select name="market" style="padding:10px"><option value="DE">Deutschland</option><option value="BR">Brasilien</option></select></label>
    <label class="t">Betrag in Euro<input type="text" name="eur" required inputmode="decimal" placeholder="12,50" style="font-size:16px"></label>
    <label class="t">Wofür<input type="text" name="note" required maxlength="80" placeholder="z. B. Google Ads" style="font-size:16px"></label><div><button class="no">Buchen</button></div></form>
  <h2>Buchungen</h2><table><tr><th>Tag</th><th>Art</th><th>Land</th><th>Kanal</th><th>Betrag</th><th>Notiz</th></tr>${rows.map((r) => `<tr><td>${e(String(r.day))}</td><td>${r.kind === 'cost' ? 'Ausgabe' : 'Einnahme'}</td><td>${e(String(r.market))}</td><td>${e(String(r.channel ?? ''))}</td><td>${(Number(r.amount_cents) / 100).toFixed(2)} ${e(String(r.currency))}</td><td>${e(String(r.note ?? ''))}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Noch keine Buchungen.</td></tr>'}</table>`;
}

function calls(): string {
  const rows = all(`SELECT l.*, (SELECT url FROM previews p WHERE p.lead_id = l.id AND deleted_at IS NULL ORDER BY id DESC LIMIT 1) AS preview
    FROM leads l WHERE l.contact_email IS NULL AND l.status = 'vorschau_gebaut' AND l.market IN ('BR','US') AND l.owner = ?`, config.owner);
  return `<h2>Ohne E-Mail (${rows.length})</h2><p class="mut">Keine öffentliche E-Mail gefunden – wir raten keine Adressen. Möglich: persönlich vorbeigehen und die Vorschau am Handy zeigen, oder anrufen. WhatsApp nur, wenn der Betrieb selbst zuerst schreibt.</p>
    <table><tr><th>Betrieb</th><th>Telefon</th><th>Adresse</th><th>Vorschau</th><th></th></tr>${rows.map((r) => `<tr><td>${e(String(r.name ?? r.slug))}</td><td>${e(String(r.phone ?? '–'))}</td><td>${e(String(r.address ?? '–'))}</td>
    <td>${r.preview ? `<a href="${e(String(r.preview))}" target="_blank" rel="noopener">öffnen</a>` : '–'}</td>
    <td><form method="post" action="/contacted"><input type="hidden" name="id" value="${r.id}"><button class="no">kontaktiert</button></form></td></tr>`).join('') || '<tr><td colspan="5" class="mut">Niemand offen.</td></tr>'}</table>`;
}

/** Setup checklist: shows only whether a value is present, never the value itself (rule 1). */
function einrichtung(): string {
  const c = config;
  const mail = Boolean(c.mail.fromAddress && (c.mail.provider === 'gmail' ? c.mail.gmail.refreshToken : c.mail.ms.secret));
  const items: [string, boolean, string, string][] = [
    ['Gewerbedaten', Boolean(c.business.name && c.business.address && c.business.taxId), 'Name, Adresse und Steuernummer. Stehen als Absender auf jedem Brief und in jeder Mail.', 'BUSINESS_NAME, BUSINESS_ADDRESS, BUSINESS_TAX_ID'],
    ['Google Places', Boolean(c.placesKey), 'Zum Finden der Läden. Ohne den Schlüssel geht „Neu suchen“ nicht.', 'GOOGLE_PLACES_API_KEY'],
    ['Cloudflare', Boolean(c.cloudflare.accountId && c.cloudflare.token), 'Stellt die Vorschau online. Ohne das wird nur lokal gebaut und kein Angebot erstellt.', 'CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN'],
    ['Stripe', Boolean(c.stripe.secret && c.stripe.links.basis), 'Zahlungslinks für die Pakete und Erkennen der Zahlung.', 'STRIPE_SECRET_KEY, STRIPE_LINK_BASIC (und _PLUS, _PRO, für Deutschland mit _DE)'],
    ['Mail-Konto', mail, 'Nur für Brasilien und USA nötig. Deutschland bekommt Briefe.', 'MAIL_FROM_ADDRESS und die Zugangsdaten des Anbieters'],
    ['Freie Fotos', Boolean(c.stock.pixabay || c.stock.pexels), 'Gekennzeichnete Beispielbilder, wenn der Laden keine eigenen freigegeben hat.', 'PIXABAY_API_KEY oder PEXELS_API_KEY'],
  ];
  const done = items.filter((i) => i[1]).length;
  return `<h2>Einrichtung</h2><p class="mut">${done} von ${items.length} erledigt. Die Werte trägst du selbst in die Datei <code>.env</code> ein und startest die Zentrale danach neu. Hier steht nur, ob etwas eingetragen ist, nie der Wert.</p>
    <div style="max-width:760px;margin-bottom:14px">${bar(done, items.length)}</div>
    <ul class="setup">${items.map(([name, ok, why, keys]) => `<li class="${ok ? 'ok' : ''}"><span class="box">${ok ? '✓' : ''}</span><b>${e(name)} ${ok ? '' : '<span class="pill">fehlt noch</span>'}</b><span>${e(why)}${ok ? '' : `<br>In der .env: <code>${e(keys)}</code>`}</span></li>`).join('')}</ul>`;
}

async function body(req: IncomingMessage): Promise<URLSearchParams> {
  let s = '';
  for await (const c of req) s += c;
  return new URLSearchParams(s);
}

function redirect(res: ServerResponse, to: string, flash?: string) {
  res.writeHead(303, { Location: flash ? `${to}${to.includes('?') ? '&' : '?'}f=${encodeURIComponent(flash)}` : to }).end();
}

async function offer(res: ServerResponse, id: number, back: string) {
  const r = await draft(id);
  if (r.letters) return redirect(res, '/drafts', 'Der Brief mit QR-Code liegt in der Freigabe zum Drucken.');
  if (r.mails) return redirect(res, '/drafts', 'Der E-Mail-Entwurf liegt in der Freigabe.');
  if (r.noContact.length) return redirect(res, '/calls', 'Keine öffentliche E-Mail gefunden. Der Laden steht unter „Ohne E-Mail“.');
  return redirect(res, back, 'Kein Angebot erstellt: Budget aufgebraucht, Adresse gesperrt oder Vorschau fehlt.');
}

createServer(async (req, res) => {
  try {
    if (!authorized(req)) return res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Vitrine Zentrale", charset="UTF-8"' }).end('login required');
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
      if (url.pathname === '/run-daily') {
        if (jobs.get('daily')?.running) return redirect(res, '/', 'Der Tageslauf läuft schon.');
        runJob('daily', 'Tageslauf', [step('Suchen, prüfen, bauen, Entwürfe anlegen, Antworten und Zahlungen abholen', 'daily.ts')]);
        return redirect(res, '/', 'Tageslauf gestartet.');
      }
      if (url.pathname === '/spend') {
        const eur = Number((f.get('eur') ?? '').replace(',', '.'));
        const market = f.get('market') === 'BR' ? 'BR' : 'DE';
        if (!(eur > 0 && eur < 10000)) return redirect(res, '/cashflow', 'Bitte einen Betrag in Euro angeben.');
        recordCost(db, market, 'sonstiges', eur, (f.get('note') ?? '').slice(0, 80));
        return redirect(res, '/cashflow', 'Ausgabe gebucht.');
      }
      if (url.pathname === '/search') {
        const city = (f.get('city') ?? '').trim().slice(0, 80);
        const branch = BRANCHES.find((b) => b.key === f.get('branch'));
        if (!city || !branch) return redirect(res, '/suche', 'Bitte Stadt und Branche angeben.');
        if (!placesReady()) return redirect(res, '/suche', 'Der Google-Places-Schlüssel fehlt noch.');
        try { useQuota(db, 'places_call', config.caps.places); } catch (err) { if (err instanceof QuotaError) return redirect(res, '/suche', err.message); throw err; }
        const places = await searchText(`${branch.label} in ${city}`, branch.type);
        const r = storePlaces(db, places.map((p) => ({ ...p, _cat: branch.key })), { max: 10, marketFromAddress: true });
        const sid = Number(db.prepare('INSERT INTO searches (city, category, owner) VALUES (?, ?, ?)').run(city, branch.label, config.owner).lastInsertRowid);
        const link = db.prepare('INSERT OR IGNORE INTO search_leads (search_id, lead_id) VALUES (?, ?)');
        for (const lid of r.leadIds) link.run(sid, lid);
        const fresh = r.leadIds.map((lid) => getLead(db, lid)).filter((l) => l.status === 'gefunden');
        if (fresh.length) runJob(`search-${sid}`, `${branch.label} in ${city} prüfen`, fresh.map((l) => step(`${l.name ?? l.slug}: Website, Tempo, Kontakt`, 'analyse.ts', ['--slug', l.slug], { optional: true })));
        return redirect(res, `/suche?s=${sid}`, `${r.leadIds.length} Läden gefunden, ${r.added} davon neu.`);
      }
      if (['/analyse-lead', '/build', '/wishes'].includes(url.pathname)) {
        const lead = getLead(db, id);
        const sid = Number(f.get('s')) || '';
        if (lead.owner !== config.owner) return redirect(res, '/suche', 'Dieser Laden gehört nicht zu deinem Gebiet.');
        const name = lead.name ?? lead.slug;
        if (url.pathname === '/analyse-lead') { runJob(`lead-${id}`, `${name} prüfen`, [step('Website, Tempo, Kontakt', 'analyse.ts', ['--slug', lead.slug])]); return redirect(res, `/suche?s=${sid}`); }
        if (url.pathname === '/build') { runJob(`lead-${id}`, `Website für ${name}`, buildSteps(lead)); return redirect(res, `/suche?s=${sid}`); }
        const notes = (f.get('notes') ?? '').trim().slice(0, 4000);
        db.prepare("UPDATE leads SET notes = ?, updated_at = datetime('now') WHERE id = ?").run(notes || null, id);
        mkdirSync(join(ROOT, 'sites', lead.slug), { recursive: true });
        writeFileSync(join(ROOT, 'sites', lead.slug, 'wuensche.md'), `# Änderungswünsche ${name}\n\n${notes || '(keine)'}\n`);
        const back = `/pruefen?id=${id}&s=${sid}`;
        const d = f.get('do');
        if (d === 'rebuild') { runJob(`lead-${id}`, `Website für ${name}`, buildSteps(lead)); return redirect(res, back, 'Wünsche gespeichert, die Website wird neu gebaut.'); }
        if (d === 'offer') return offer(res, id, back);
        return redirect(res, back, 'Wünsche gespeichert.');
      }
      if (url.pathname === '/contacted') { setStatus(db, id, 'gesendet'); return redirect(res, '/calls', 'Markiert.'); }
      return res.writeHead(404).end();
    }
    if (url.pathname === '/font.woff2') {
      const font = await readFile(FONT).catch(() => null);
      return font ? res.writeHead(200, { 'Content-Type': 'font/woff2', 'Cache-Control': 'max-age=86400' }).end(font) : res.writeHead(404).end();
    }
    if (url.pathname.startsWith('/shot/')) {
      const slug = normalize(url.pathname.slice(6)).replace(/[^a-z0-9-]/g, '');
      const img = await readFile(join(ROOT, 'sites', slug, ...(url.searchParams.get('full') ? ['check', 'mobile.png'] : ['preview-mobile.png']))).catch(() => null);
      return img ? res.writeHead(200, { 'Content-Type': 'image/png' }).end(img) : res.writeHead(404).end();
    }
    if (url.pathname.startsWith('/letter/')) {
      const m = one("SELECT m.body, l.owner FROM mails m JOIN leads l ON l.id = m.lead_id WHERE m.id = ? AND m.kind = 'brief'", Number(url.pathname.slice(8))) as { body: string; owner: string } | undefined;
      const pdf = m && m.owner === config.owner ? await readFile(m.body).catch(() => null) : null;
      return pdf ? res.writeHead(200, { 'Content-Type': 'application/pdf' }).end(pdf) : res.writeHead(404).end('not found');
    }
    const views: Record<string, (u: URL) => string> = { '/suche': suche, '/pruefen': pruefen, '/': overview, '/drafts': drafts, '/replies': replies, '/leads': leads, '/calls': calls, '/cashflow': cashflow, '/einrichtung': einrichtung };
    const view = views[url.pathname];
    if (!view) return res.writeHead(404).end('not found');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page(view(url), url.searchParams.get('f') ?? '', url.pathname));
  } catch (err) {
    console.error(err);
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(LOCAL ? String((err as Error).stack) : 'Fehler – siehe Server-Log');
  }
}).listen(PORT, HOST, () => console.log(`Vitrine Zentrale: http://${HOST}:${PORT}${PASSWORD ? ' (Login aktiv)' : ''}`));
