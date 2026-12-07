// Daily run – the whole pipeline with caps. Safe to run from cron / Task Scheduler / `claude -p`.
// Steps without keys in .env are skipped (with a note), so the run never half-sends anything.
// Usage: node scripts/daily.ts [--git] [--claude-briefs] [--dry]
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { config, ROOT } from './lib/config.ts';
import { openDb, usedToday } from './lib/db.ts';
import { syncSperrliste } from './lib/shared.ts';
import { arg, today } from './lib/util.ts';
import { report } from './cashflow.ts';

const log: string[] = [];
const say = (s: string) => { console.log(s); log.push(s); };
const node = (script: string, ...args: string[]) => {
  const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(ROOT, 'scripts', script), ...args], { cwd: ROOT, encoding: 'utf8', env: process.env });
  const out = (r.stdout + r.stderr).trim();
  say(`▸ ${script} ${args.join(' ')}\n${out.split('\n').map((l) => '  ' + l).join('\n')}`);
  return r.status === 0;
};
const git = (...a: string[]) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' });

async function main() {
  const dry = arg('dry') === 'true';
  if (arg('git') === 'true') {
    const r = git('pull', '--rebase', '--autostash');
    say(`git pull: ${r.status === 0 ? 'ok' : r.stderr.trim()}`);
  }
  const db = openDb();
  say(`Sperrliste synchronisiert: ${syncSperrliste(db)} Einträge`);
  node('purge.ts');

  if (config.placesKey) node('places.ts');
  else say('⏭  Lead-Suche übersprungen: GOOGLE_PLACES_API_KEY fehlt');
  node('analyse.ts', '--limit', String(config.caps.leads));
  node('brief.ts');
  if (arg('claude-briefs') === 'true') {
    // Let Claude improve the drafted briefs (copy, menu, highlights) following the recherche skill.
    const r = spawnSync('claude', ['-p', 'Nutze den Skill recherche für alle Leads mit Status analysiert (sites/<slug>/brief.json verbessern). Halte dich an CLAUDE.md.',
      '--allowedTools', 'Read,Write,Edit,Bash(node scripts/*)'], { cwd: ROOT, encoding: 'utf8', timeout: 30 * 60e3 });
    say(`claude recherche: ${r.status === 0 ? 'ok' : (r.stderr || 'nicht verfügbar').slice(0, 300)}`);
  }
  if (config.cloudflare.token) node('preview.ts', '--limit', String(config.caps.previews));
  else say('⏭  Vorschau-Deploy übersprungen: CLOUDFLARE_API_TOKEN fehlt');
  node('outreach.ts', 'draft');
  node('outreach.ts', 'followups');

  const mailReady = config.mail.fromAddress && (config.mail.provider === 'gmail' ? config.mail.gmail.refreshToken : config.mail.ms.secret);
  if (mailReady) node('inbox.ts');
  else say('⏭  Posteingang übersprungen: Mail-Zugang fehlt');
  if (config.stripe.secret) node('payments.ts');
  else say('⏭  Zahlungen übersprungen: STRIPE_SECRET_KEY fehlt');

  if (mailReady && !dry) node('outreach.ts', 'send'); // sends only approved mails (Phase 1) – or drafts too in auto mode after PHASE1_UNTIL
  const waiting = db.prepare("SELECT count(*) AS n FROM mails WHERE state = 'entwurf'").get() as { n: number };
  say(`\nWartet auf Freigabe: ${waiting.n} · Mails heute: ${usedToday(db, 'mail')}/${config.caps.mails} · Places heute: ${usedToday(db, 'places_call')}/${config.caps.places}`);

  say('\n' + report(db, 30));

  if (arg('git') === 'true') {
    git('add', 'data/shared');
    const c = git('commit', '-m', `shared lists ${today()} (${config.owner})`);
    if (c.status === 0) say(`git push: ${git('push').status === 0 ? 'ok' : 'fehlgeschlagen'}`);
  }
  mkdirSync(join(ROOT, 'data', 'runs'), { recursive: true });
  appendFileSync(join(ROOT, 'data', 'runs', `${today()}.log`), `\n=== ${new Date().toISOString()} ===\n${log.join('\n')}\n`);
}

main();
