// Step 8 – after payment: build the final site from customer-confirmed data, go live, hand over.
// Input: sites/<slug>/customer.json (from the customer form; see templates/customer.example.json).
// Usage:
//   node scripts/finalize.ts --slug x              build + check + deploy final site, DNS guide, handover draft, invoice data
//   node scripts/finalize.ts --slug x --check-domain    domain status; when active -> status live
//   node scripts/finalize.ts --slug x --zip        also create site.zip (customer hosts it himself)
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { config, ROOT } from './lib/config.ts';
import { openDb, getLead, setStatus } from './lib/db.ts';
import { validateBrief, type Brief } from './lib/brief.ts';
import { buildSite } from './build-site.ts';
import { checkSite } from './check-site.ts';
import { deployDir, addDomain, domainStatus, ensureZone, pointZoneToPages, deleteProject } from './lib/cloudflare.ts';
import { escapeHtml, arg } from './lib/util.ts';

type Customer = {
  confirmedAt: string;                       // when the customer confirmed (form timestamp)
  legal: { legalName: string; taxId?: string; address: string; email: string; responsible?: string };
  domain?: string;                           // e.g. bistromarealta.com.br (without www)
  dnsMode?: 'nameservers' | 'www-cname';
  overrides?: Partial<Brief>;                // real menu, hours, texts, whatsapp, images (customer's own)
  imagesConsent?: boolean;                   // customer uploaded/approved real photos
};

const db = openDb();

export async function finalize(slug: string, opts: { zip?: boolean } = {}) {
  const lead = getLead(db, slug);
  const dir = join(ROOT, 'sites', slug);
  const custPath = join(dir, 'customer.json');
  if (!existsSync(custPath)) throw new Error(`customer.json fehlt (${custPath}) – Daten aus dem Kundenformular eintragen, Vorlage: templates/customer.example.json`);
  const paid = db.prepare('SELECT * FROM payments WHERE lead_id = ? ORDER BY id DESC LIMIT 1').get(lead.id) as { package: string; amount_cents: number; currency: string; stripe_ref: string; paid_at: string } | undefined;
  if (!paid && arg('force') !== 'true') throw new Error('Keine Zahlung gefunden – erst scripts/payments.ts (oder --force, wenn anders bezahlt)');

  const c: Customer = JSON.parse(readFileSync(custPath, 'utf8'));
  const preview: Brief = JSON.parse(readFileSync(join(dir, 'brief.json'), 'utf8'));
  const final: Brief = {
    ...preview, ...(c.overrides ?? {}),
    mode: 'final',
    legal: { ...c.legal, confirmedAt: c.confirmedAt },
    domain: c.domain,
    sources: { ...preview.sources, ...Object.fromEntries(Object.keys(c.overrides ?? {}).map((k) => [k, `customer form ${c.confirmedAt}`])), legal: `customer form ${c.confirmedAt}` },
  };
  // owner photos: only with the customer's consent from the form; AI examples are dropped on the final site
  if (final.images) {
    const ai = final.images.source === 'ai' || (final.images.aiGenerated && !final.images.source);
    if (ai) delete final.images;
    else if (c.imagesConsent) final.images = { ...final.images, consent: final.images.consent ?? { by: 'customer form', at: c.confirmedAt, how: 'imagesConsent in customer form' } };
    else delete final.images;
  }
  if (final.menuNote && c.overrides?.menu) delete final.menuNote;
  const errs = validateBrief(final);
  if (errs.length) throw new Error(`final brief ungültig: ${errs.join('; ')}`);

  const finalDir = join(dir, 'final');
  mkdirSync(finalDir, { recursive: true });
  const briefPath = join(finalDir, 'brief.json');
  writeFileSync(briefPath, JSON.stringify(final, null, 2));
  // final site keeps the preview's public/ assets only if the customer consented
  const dist = buildSite(briefPath, join(finalDir, 'dist'));
  const check = await checkSite(dist, join(finalDir, 'check'), 90);
  if (!check.ok) throw new Error(`Qualitäts-Check nicht bestanden: ${JSON.stringify(check.lighthouse)} ${check.brokenLinks.join(',')} ${check.overflow.join(',')} ${check.consoleErrors.join(',')}`);

  if (opts.zip) spawnSync(process.platform === 'win32' ? 'tar' : 'zip', process.platform === 'win32' ? ['-a', '-cf', join(dir, 'site.zip'), '.'] : ['-qr', join(dir, 'site.zip'), '.'], { cwd: dist });

  const project = `s-${slug}`.slice(0, 58);
  const url = await deployDir(project, dist);
  db.prepare("INSERT INTO previews (lead_id, url, project, kind, template, lighthouse_mobile) VALUES (?, ?, ?, 'final', ?, ?)")
    .run(lead.id, url, project, final.category, check.lighthouse.perf);

  let nameservers: string[] = [];
  if (c.domain) {
    if ((c.dnsMode ?? 'nameservers') === 'nameservers') {
      const zone = await ensureZone(c.domain);
      await pointZoneToPages(zone, project);
      nameservers = zone.name_servers;
      await addDomain(project, c.domain);
    }
    await addDomain(project, `www.${c.domain}`);
  }
  writeFileSync(join(dir, 'dns-anleitung.md'), dnsGuide(final.name, c, project, nameservers));

  // handover mail draft (sent only after approval like every mail)
  const to = c.legal.email;
  const live = c.domain ? `https://${c.domain}` : url;
  const text = [
    `Olá, equipe do ${final.name}!`, '',
    `O site de vocês está pronto: ${url}`,
    ...(c.domain ? ['', `Para ele aparecer em ${live}, falta só um passo de 2 minutos no painel do domínio:`, '', dnsSteps(c, project, nameservers)] : []),
    '', 'Qualquer ajuste, é só responder este e-mail.',
    '', 'Obrigado pela confiança!', config.mail.fromName || config.business.name,
    '—', [config.business.name, config.business.address].filter(Boolean).join(' · '),
  ].join('\n');
  db.prepare("INSERT INTO mails (lead_id, kind, direction, to_address, subject, body, html, state) VALUES (?, 'uebergabe', 'out', ?, ?, ?, ?, 'entwurf')")
    .run(lead.id, to, `Seu site está pronto – ${final.name}`, text, `<pre style="font:14px/1.5 Arial,sans-serif;white-space:pre-wrap">${escapeHtml(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</pre>`);

  // invoice data only – tax decisions stay with Noah + Steuerberater
  writeFileSync(join(dir, 'rechnung.json'), JSON.stringify({
    seller: config.business, buyer: c.legal, item: `Website ${final.name} – Paket ${paid?.package ?? '?'}`,
    amount: (paid?.amount_cents ?? 0) / 100, currency: paid?.currency ?? config.prices.currency,
    paidAt: paid?.paid_at, stripeRef: paid?.stripe_ref, createdAt: new Date().toISOString(),
    note: 'Nur Rechnungsdaten. Steuerliche Behandlung (Land, USt/ISS) klärt Noah mit dem Steuerberater.',
  }, null, 2));

  // the preview has done its job
  const old = db.prepare("SELECT id, project FROM previews WHERE lead_id = ? AND kind = 'preview' AND deleted_at IS NULL").all(lead.id) as { id: number; project: string | null }[];
  for (const p of old) {
    if (p.project) await deleteProject(p.project).catch(() => {});
    db.prepare("UPDATE previews SET deleted_at = datetime('now') WHERE id = ?").run(p.id);
  }
  setStatus(db, lead.id, c.domain ? 'bezahlt' : 'live');
  return { url, nameservers };
}

function dnsSteps(c: Customer, project: string, ns: string[]): string {
  if ((c.dnsMode ?? 'nameservers') === 'nameservers') {
    return [`No site onde vocês registraram o domínio (para .br: registro.br → seu domínio → DNS → "Alterar servidores DNS"), troque os servidores DNS por:`,
      ...ns.map((n, i) => `   Servidor ${i + 1}: ${n}`), 'e salve. Em algumas horas o site aparece no endereço de vocês.'].join('\n');
  }
  return `No painel do domínio, crie uma entrada DNS: Tipo CNAME · Nome www · Valor ${project}.pages.dev`;
}

function dnsGuide(name: string, c: Customer, project: string, ns: string[]): string {
  return `# DNS-Anleitung – ${name}\n\nDomain: ${c.domain ?? '(keine)'}\nProjekt: ${project}.pages.dev\nWeg: ${c.dnsMode ?? 'nameservers'}\n\n## Text für den Kunden\n\n${c.domain ? dnsSteps(c, project, ns) : 'Keine eigene Domain – Website läuft unter der pages.dev-Adresse.'}\n\n## Prüfen\n\n\`node scripts/finalize.ts --slug <slug> --check-domain\`\n\nVorher: In Cloudflare kontrollieren, ob alle MX/TXT-Einträge (E-Mail!) der alten DNS übernommen wurden.\n\nAnbieter-Details: docs/dns/README.md\n`;
}

async function checkDomain(slug: string) {
  const lead = getLead(db, slug);
  const c: Customer = JSON.parse(readFileSync(join(ROOT, 'sites', slug, 'customer.json'), 'utf8'));
  const p = db.prepare("SELECT project FROM previews WHERE lead_id = ? AND kind = 'final' ORDER BY id DESC LIMIT 1").get(lead.id) as { project: string };
  if (!c.domain) return console.log('Keine Domain.');
  const st = await domainStatus(p.project, c.domain).catch(() => domainStatus(p.project, `www.${c.domain}`));
  console.log(`${c.domain}: ${st.status}`);
  if (st.status === 'active') { setStatus(db, lead.id, 'live'); console.log('→ Status live. Übergabe-Mail freigeben + senden.'); }
}

if (process.argv[1]?.endsWith('finalize.ts')) {
  const slug = arg('slug');
  if (!slug) { console.error('--slug angeben'); process.exit(2); }
  (arg('check-domain') === 'true' ? checkDomain(slug) : finalize(slug, { zip: arg('zip') === 'true' }).then((r) => console.log(`Final live: ${r.url}${r.nameservers.length ? ` · Nameserver: ${r.nameservers.join(', ')}` : ''}`)))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
