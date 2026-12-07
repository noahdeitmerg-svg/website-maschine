// Full pipeline on fixtures, in a temp DB + temp shared dir. No network, no real sends.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync, spawn, type ChildProcess } from 'node:child_process';

const tmp = mkdtempSync(join(tmpdir(), 'wm-'));
const env = {
  ...process.env, DB_PATH: join(tmp, 'leads.db'), SHARED_DIR: tmp, OWNER: 'noah', MARKET: 'BR',
  BUSINESS_NAME: 'Estúdio Teste', BUSINESS_ADDRESS: 'Rua Teste 1, Recife', MAIL_FROM_NAME: 'Noah',
  STRIPE_LINK_BASIC: 'https://buy.stripe.com/test_basic', CUSTOMER_FORM_URL: 'https://tally.so/r/test',
};
writeFileSync(join(tmp, 'claimed.csv'), 'place_id,owner,claimed_at\nTEST_place_003,partner,2026-12-01\n');
writeFileSync(join(tmp, 'sperrliste.csv'), 'value,reason,added_at\n');
const run = (script: string, ...args: string[]) => {
  const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', `scripts/${script}`, ...args], { env, encoding: 'utf8', timeout: 900000 });
  if (r.status !== 0) throw new Error(`${script} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
};
let server: ChildProcess;

// separate process: spawnSync below blocks this event loop, an in-process server could not answer
before(async () => {
  server = spawn(process.execPath, ['tests/serve-fixtures.ts', 'tests/fixtures/sites', '4599'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
});
after(() => server?.kill());

test('pipeline: find -> analyse -> brief -> preview -> draft -> reply -> payment', { timeout: 600000 }, async () => {
  const found = run('places.ts', '--fixture', 'tests/fixtures/places-recife.json');
  assert.match(found, /Neue Leads: 3/); // closed one skipped, partner-claimed one skipped

  const an = run('analyse.ts', '--no-lighthouse');
  assert.match(an, /bistro-mare-alta-teste: Score \d+ ✓ \| Mail: contato@bistromarealta-teste\.com\.br/);
  assert.match(an, /padaria-sol-nascente-teste: Score \d+ ✗/);

  run('brief.ts');
  const prev = run('preview.ts', '--fake-deploy', '--min', '0');
  assert.match(prev, /bistro-mare-alta-teste: ✓/);
  const html = readFileSync('sites/bistro-mare-alta-teste/dist/index.html', 'utf8');
  assert.match(html, /noindex/);
  assert.match(readFileSync('sites/bistro-mare-alta-teste/dist/robots.txt', 'utf8'), /Disallow: \//);

  const d = run('outreach.ts', 'draft');
  assert.match(d, /Entwürfe: 1 Mails/);
  assert.match(d, /Ohne E-Mail/);

  // nothing is sent without approval
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(env.DB_PATH);
  const draft = db.prepare("SELECT * FROM mails WHERE kind = 'erstmail'").get() as { state: string; body: string; lead_id: number };
  assert.equal(draft.state, 'entwurf');
  assert.match(draft.body, /SAIR/);
  assert.match(draft.body, /Estúdio Teste · Rua Teste 1, Recife/);

  // simulate send + a "yes" reply + a Stripe payment, via the real handlers
  db.prepare("UPDATE mails SET state = 'gesendet', sent_at = datetime('now') WHERE kind = 'erstmail'").run();
  db.prepare("UPDATE leads SET status = 'gesendet' WHERE id = ?").run(draft.lead_id);
  db.close();
  const script = `
    const { handleIncoming } = await import('./scripts/inbox.ts');
    const { recordPayment } = await import('./scripts/payments.ts');
    const r1 = handleIncoming({ id: 'm1', from: 'contato@bistromarealta-teste.com.br', subject: 'Re: Uma ideia', text: 'Sim, temos interesse!', receivedAt: new Date().toISOString() });
    const slug = recordPayment({ id: 'cs_test_1', client_reference_id: 'bistro-mare-alta-teste', amount_total: 49700, currency: 'brl', created: Math.floor(Date.now()/1000), payment_status: 'paid' });
    const again = recordPayment({ id: 'cs_test_1', client_reference_id: 'bistro-mare-alta-teste', amount_total: 49700, currency: 'brl', created: Math.floor(Date.now()/1000), payment_status: 'paid' });
    console.log(JSON.stringify({ r1, slug, again }));`;
  const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', script], { env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim().split('\n').pop()!);
  assert.equal(out.r1.klass, 'ja');
  assert.equal(out.slug, 'bistro-mare-alta-teste');
  assert.equal(out.again, undefined); // idempotent

  const db2 = new DatabaseSync(env.DB_PATH);
  const lead = db2.prepare("SELECT status FROM leads WHERE slug = 'bistro-mare-alta-teste'").get() as { status: string };
  assert.equal(lead.status, 'bezahlt');
  const reply = db2.prepare("SELECT body FROM mails WHERE kind = 'antwort' AND direction = 'out'").get() as { body: string };
  assert.match(reply.body, /client_reference_id=bistro-mare-alta-teste/);
  assert.match(reply.body, /tally\.so\/r\/test\?lead=bistro-mare-alta-teste/);

  // unsubscribe goes to the shared list
  const s2 = `const { handleIncoming } = await import('./scripts/inbox.ts');
    console.log(JSON.stringify(handleIncoming({ id: 'm2', from: 'contato@bistromarealta-teste.com.br', subject: 'Re', text: 'SAIR', receivedAt: new Date().toISOString() })));`;
  spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', s2], { env, encoding: 'utf8' });
  assert.match(readFileSync(join(tmp, 'sperrliste.csv'), 'utf8'), /contato@bistromarealta-teste\.com\.br,abgemeldet/);
  db2.close();
  assert.ok(existsSync('sites/bistro-mare-alta-teste/preview-mobile.png'));
});
