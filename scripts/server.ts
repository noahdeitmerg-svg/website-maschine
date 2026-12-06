// 24/7 runner for a server: keeps the dashboard up and runs the pipeline on a schedule.
// - daily pipeline (`daily.ts --git`) once per weekday at DAILY_AT (server time zone, set TZ)
// - every CHECK_EVERY_MIN minutes: inbox, payments, send already-approved mails
// Usage: npm run server   (Docker: see docs/server.md)
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { config, ROOT } from './lib/config.ts';

const DAILY_AT = process.env.DAILY_AT || '09:30';
const EVERY_MIN = Math.max(5, Number(process.env.CHECK_EVERY_MIN || 30));
const WEEKDAYS_ONLY = (process.env.DAILY_WEEKDAYS_ONLY ?? 'true') !== 'false';
const logDir = join(ROOT, 'data', 'runs');
mkdirSync(logDir, { recursive: true });

const stamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
function log(msg: string) {
  const line = `[${stamp()}] ${msg}`;
  console.log(line);
  appendFileSync(join(logDir, 'server.log'), line + '\n');
}

let busy = false; // never run two pipeline jobs at the same time (one SQLite writer)
function run(label: string, script: string, ...args: string[]) {
  const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(ROOT, 'scripts', script), ...args], {
    cwd: ROOT, encoding: 'utf8', env: process.env, timeout: 60 * 60 * 1000,
  });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();
  log(`${label}: ${r.status === 0 ? 'ok' : `Fehler (${r.status ?? r.signal})`}${out ? '\n  ' + out.split('\n').slice(-15).join('\n  ') : ''}`);
}
function job(label: string, steps: () => void) {
  if (busy) return log(`${label}: übersprungen (anderer Lauf aktiv)`);
  busy = true;
  try { steps(); } finally { busy = false; }
}

function startDashboard() {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(ROOT, 'scripts', 'dashboard.ts')], {
    cwd: ROOT, env: process.env, stdio: 'inherit',
  });
  child.on('exit', (code) => {
    log(`Dashboard beendet (${code}) – Neustart in 5 s`);
    setTimeout(startDashboard, 5000);
  });
}

const [hh, mm] = DAILY_AT.split(':').map(Number);
let lastDaily = '';
let lastCheck = 0;
function tick() {
  const now = new Date();
  const day = now.toLocaleDateString('sv'); // YYYY-MM-DD in TZ
  const weekday = now.getDay();
  const due = now.getHours() > hh || (now.getHours() === hh && now.getMinutes() >= mm);
  if (due && lastDaily !== day && (!WEEKDAYS_ONLY || (weekday >= 1 && weekday <= 5))) {
    lastDaily = day;
    job('Tageslauf', () => run('Tageslauf', 'daily.ts', '--git'));
    lastCheck = Date.now();
    return;
  }
  if (Date.now() - lastCheck >= EVERY_MIN * 60_000) {
    lastCheck = Date.now();
    job('Prüfung', () => {
      const mailReady = config.mail.fromAddress && (config.mail.provider === 'gmail' ? config.mail.gmail.refreshToken : config.mail.ms.secret);
      if (mailReady) run('Postfach', 'inbox.ts');
      if (config.stripe.secret) run('Zahlungen', 'payments.ts');
      if (mailReady) run('Freigegebene senden', 'outreach.ts', 'send');
      if (!mailReady && !config.stripe.secret) log('Prüfung: nichts zu tun (Mail/Stripe noch nicht eingerichtet)');
    });
  }
}

log(`Server gestartet – Tageslauf ${DAILY_AT}${WEEKDAYS_ONLY ? ' (Mo–Fr)' : ''}, Prüfung alle ${EVERY_MIN} min, Zeitzone ${process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone}`);
if (spawnSync('git', ['--version']).status !== 0) log('Hinweis: git fehlt – gemeinsame Listen werden nicht synchronisiert');
startDashboard();
// don't fire a full daily run immediately after a restart past DAILY_AT – only from the next day on
{
  const n = new Date();
  const pastDue = n.getHours() > hh || (n.getHours() === hh && n.getMinutes() >= mm);
  if (pastDue && process.env.RUN_DAILY_ON_START !== 'true') lastDaily = n.toLocaleDateString('sv');
}
lastCheck = Date.now() - EVERY_MIN * 60_000 + 60_000; // first check after ~1 min
setInterval(tick, 30_000);
