// Step 3b – draft sites/<slug>/brief.json from lead data + research-raw.json.
// The `recherche` skill (Claude) then improves copy, menu and highlights. This drafter never invents facts.
// Usage: node scripts/brief.ts --slug x [--force]
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { config, ROOT } from './lib/config.ts';
import { openDb, getLead, type Lead } from './lib/db.ts';
import { countryToMarket } from './lib/locale.ts';
import { toCategory, validateBrief, type Brief, type Lang } from './lib/brief.ts';
import { defaultCopy, defaultSteps } from './lib/copy.ts';
import { arg } from './lib/util.ts';

type Raw = { socials: string[]; pages: { url: string; title: string; text: string }[] };

export function draftBrief(lead: Lead): Brief {
  const lang: Lang = countryToMarket(lead.market).lang;
  const category = toCategory(lead.category);
  const copy = defaultCopy(category, lang);
  const rawPath = join(ROOT, 'sites', lead.slug, 'research-raw.json');
  const raw: Raw | undefined = existsSync(rawPath) ? JSON.parse(readFileSync(rawPath, 'utf8')) : undefined;
  const sources: Record<string, string> = { tagline: 'own copy', intro: 'own copy', highlights: 'own copy' };
  const name = lead.name!.replace(/\s*\(Teste\)\s*$/, '');
  sources.name = 'Google Places (cache)';

  const b: Brief = {
    slug: lead.slug, mode: 'preview', lang, category, name,
    tagline: copy.tagline, intro: copy.intro, highlights: copy.highlights, sources,
  };
  if (lead.address) {
    b.address = lead.address; sources.address = 'Google Places (cache)';
    b.mapQuery = `${name}, ${lead.address}`;
    b.city = lead.address.split(' - ').slice(-2, -1)[0]?.split(',')[0]?.trim();
  }
  if (lead.phone) { b.phone = lead.phone; sources.phone = 'Google Places (cache)'; }

  if (raw) {
    const allText = raw.pages.map((p) => p.text).join('\n');
    const wa = raw.socials.find((s) => /wa\.me\/(\d+)|whatsapp\.com\/send\?phone=(\d+)/.test(s));
    const waDigits = wa?.match(/(\d{10,15})/)?.[1];
    if (waDigits) { b.whatsapp = waDigits; sources.whatsapp = wa!; }
    const ig = raw.socials.find((s) => /instagram\.com\/[^/?#]+/.test(s));
    if (ig) { b.socials = { ...(b.socials ?? {}), instagram: ig }; sources.socials = raw.pages[0].url; }
    const fb = raw.socials.find((s) => /facebook\.com\//.test(s));
    if (fb) b.socials = { ...(b.socials ?? {}), facebook: fb };
    const ifood = raw.socials.find((s) => /ifood\.com\.br/.test(s));
    if (ifood) b.socials = { ...(b.socials ?? {}), ifood };
    // menu lines like "Moqueca de camarão – R$ 89" (fact: dish + price), shown with a "to be confirmed" note
    const items = [...allText.matchAll(/^\s*([A-ZÀ-Úa-zà-ú][^\n–\-:]{2,60})\s*[–\-:]\s*(R\$\s?\d+[.,]?\d*)\s*$/gm)]
      .map((m) => ({ name: m[1].trim(), price: m[2].replace(/\s+/, ' ') }));
    // German sites list prices without a dash: "Cappuccino 3,40 €"
    if (lang === 'de') items.push(...[...allText.matchAll(/^\s*([A-ZÄÖÜa-zäöü][^\n€]{2,60}?)\s+(\d{1,3},\d{2}\s?€)\s*$/gm)].map((m) => ({ name: m[1].trim(), price: m[2].replace(/\s+/, ' ') })));
    if (items.length >= 3) {
      b.menu = [{ section: lang === 'pt-BR' ? 'Destaques' : lang === 'de' ? 'Aus der Karte' : 'Highlights', items: items.slice(0, 12) }];
      sources.menu = raw.pages.find((p) => p.text.includes(items[0].name))?.url ?? raw.pages[0].url;
    }
  }
  if (!b.menu && ['restaurant', 'cafe', 'bakery', 'bar'].includes(category)) {
    b.menuNote = lang === 'pt-BR'
      ? 'Prévia: aqui entra o cardápio completo, com fotos e preços, depois que vocês aprovarem.'
      : lang === 'de' ? 'Vorschau: Hier steht Ihre vollständige Karte mit Fotos und Preisen, sobald Sie zustimmen.'
      : 'Preview: your full menu with photos and prices goes here once you approve.';
  } else if (b.menu) {
    b.menuNote = lang === 'pt-BR' ? 'Itens e valores retirados do site atual – a confirmar.' : lang === 'de' ? 'Angebot und Preise von Ihrer bisherigen Website übernommen – bitte bestätigen.' : 'Items and prices taken from your current site – to be confirmed.';
  }
  if (lead.website_kind === 'social' && lead.website) {
    const host = new URL(lead.website).hostname;
    const key = /instagram/.test(host) ? 'instagram' : /facebook|fb\.com/.test(host) ? 'facebook' : /ifood/.test(host) ? 'ifood' : undefined;
    if (key) { b.socials = { ...(b.socials ?? {}), [key]: lead.website }; sources.socials = 'Google Places (cache)'; }
  }
  const steps = defaultSteps(category, lang);
  if (steps) { b.steps = steps; sources.steps = 'own copy'; }
  b.booking = b.whatsapp ? { kind: 'whatsapp' } : b.phone ? { kind: 'phone' } : { kind: 'form' };
  if (lead.contact_email) { b.email = lead.contact_email; sources.email = lead.email_source ?? 'website'; }
  return b;
}

function main() {
  const db = openDb();
  const slug = arg('slug');
  const leads = slug ? [getLead(db, slug)]
    : (db.prepare("SELECT * FROM leads WHERE status = 'analysiert' AND owner = ?").all(config.owner) as Lead[]);
  for (const lead of leads) {
    const dir = join(ROOT, 'sites', lead.slug);
    const file = join(dir, 'brief.json');
    if (existsSync(file) && arg('force') !== 'true') { console.log(`${lead.slug}: brief.json existiert schon`); continue; }
    mkdirSync(dir, { recursive: true });
    const b = draftBrief(lead);
    const errs = validateBrief(b);
    writeFileSync(file, JSON.stringify(b, null, 2));
    console.log(`${lead.slug}: brief.json ${errs.length ? 'mit Problemen: ' + errs.join('; ') : 'ok'}`);
  }
}

if (process.argv[1]?.endsWith('brief.ts')) main();
