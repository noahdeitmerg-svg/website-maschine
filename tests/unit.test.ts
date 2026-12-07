import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreSite, reviewIssues } from '../scripts/lib/score.ts';
import { classify, stripQuoted } from '../scripts/lib/classify.ts';
import { extractEmails, pickEmail, slugify, websiteKind } from '../scripts/lib/util.ts';
import { validateBrief, toCategory, type Brief } from '../scripts/lib/brief.ts';
import { buildMime } from '../scripts/lib/mailer.ts';
import { detectLocale } from '../scripts/lib/locale.ts';

test('websiteKind', () => {
  assert.equal(websiteKind(undefined), 'none');
  assert.equal(websiteKind('https://www.instagram.com/x'), 'social');
  assert.equal(websiteKind('https://linktr.ee/x'), 'social');
  assert.equal(websiteKind('https://bistro.com.br'), 'own');
});

test('slugify handles accents', () => {
  assert.equal(slugify('Bistrô Maré Alta (Teste)'), 'bistro-mare-alta-teste');
});

test('emails: extract real ones, never junk', () => {
  const found = extractEmails('Fale: contato@bistro.com.br, logo@2x.png, x@sentry.io, mailto:Reservas@Bistro.com.br.');
  assert.deepEqual(found.sort(), ['contato@bistro.com.br', 'reservas@bistro.com.br']);
  assert.equal(pickEmail(['dpo@bistro.com.br', 'fulano@gmail.com', 'contato@bistro.com.br'], 'https://bistro.com.br'), 'contato@bistro.com.br');
  assert.equal(pickEmail([], 'https://x.com'), undefined);
});

test('score: no site >= 60, good site < 60, old site >= 60', () => {
  assert.ok(scoreSite({ websiteKind: 'none' }).score >= 60);
  assert.ok(scoreSite({ websiteKind: 'social' }).score >= 60);
  const good = scoreSite({ websiteKind: 'own', reachable: true, https: true, viewport: true, mobileOverflow: false, perf: 90, seo: 95, hasMenuOrServices: true, hasContact: true, hasPrivacyOrImprint: true, copyrightYear: 2026, legacyMarkup: false }, 2026);
  assert.ok(good.score < 60, `good=${good.score}`);
  const old = scoreSite({ websiteKind: 'own', reachable: true, https: false, viewport: false, perf: 40, hasMenuOrServices: false, menuOnlyPdf: true, hasContact: false, copyrightYear: 2014, legacyMarkup: true }, 2026);
  assert.ok(old.score >= 60);
  assert.equal(old.findings[0].key, 'not_mobile');
});

test('review issues are keys only', () => {
  assert.deepEqual(reviewIssues(['Horário no Google estava errado', 'ninguém atende o telefone']).sort(), ['hours', 'phone']);
});

test('classify replies', () => {
  assert.equal(classify('Re: site', 'Sim!'), 'ja');
  assert.equal(classify('Re: site', 'Temos interesse, pode mandar'), 'ja');
  assert.equal(classify('Re: site', 'SAIR'), 'abmelden');
  assert.equal(classify('Re', 'Por favor remova meu email'), 'abmelden');
  assert.equal(classify('Re', 'Não temos interesse, obrigado'), 'nein');
  assert.equal(classify('Re', 'Quanto custa o plano com domínio?'), 'frage');
  assert.equal(classify('Re', 'Sim, mas quanto custa?'), 'frage');
  assert.equal(classify('Re', 'Yes please'), 'ja');
  assert.equal(classify('Re', 'ok\n\nEm 10/12/2026 Noah escreveu:\n> Responda SAIR para não receber'), 'ja');
  assert.equal(stripQuoted('oi\nOn Mon, Noah wrote:\n> x'), 'oi');
});

test('brief validation enforces rules', () => {
  const base: Partial<Brief> = { slug: 'x', mode: 'preview', lang: 'pt-BR', category: 'restaurant', name: 'X', tagline: 't', intro: 'i', highlights: [], sources: {} };
  assert.deepEqual(validateBrief({ ...base }), []);
  assert.ok(validateBrief({ ...base, phone: '1' }).some((e) => e.includes('source')));
  assert.ok(validateBrief({ ...base, images: { hero: 'a.jpg' } }).some((e) => e.includes('AI')));
  assert.ok(validateBrief({ ...base, mode: 'final' }).some((e) => e.includes('confirmed')));
  assert.equal(toCategory('seafood_restaurant'), 'restaurant');
  assert.equal(toCategory('coffee_shop'), 'cafe');
});

test('mime has unsubscribe header and utf-8 subject', () => {
  const m = buildMime({ to: 'a@b.com', subject: 'Ideia de site – Maré', text: 'oi', html: '<b>oi</b>' }, 'me@x.com');
  assert.match(m, /List-Unsubscribe: <mailto:me@x.com\?subject=SAIR>/);
  assert.match(m, /Subject: =\?UTF-8\?B\?/);
});

test('locale follows the business location, not .env', () => {
  assert.equal(detectLocale({ address: 'Av. Boa Viagem, 1000 – Boa Viagem, Recife – PE, 51020-000', fallback: 'DE' }).lang, 'pt-BR');
  assert.equal(detectLocale({ placesCountry: 'DE', fallback: 'BR' }).market, 'DE');
  assert.equal(detectLocale({ city: 'München, Deutschland' }).lang, 'de');
  assert.equal(detectLocale({ phone: '+43 1 234567' }).market, 'DE'); // Austria → German, letters only
  assert.equal(detectLocale({ website: 'https://cafe-x.de/' }).lang, 'de');
  assert.equal(detectLocale({ placesCountry: 'US' }).lang, 'en');
  assert.equal(detectLocale({ country: 'fr' }).market, 'FR'); // unknown market → never cold email (outreach letter path)
  assert.equal(detectLocale({ fallback: 'BR' }).market, 'BR');
});

test('owner photos need consent before publishing (rule 4)', () => {
  const base = { slug: 'x', mode: 'preview', lang: 'pt-BR', category: 'cafe', name: 'X', tagline: 't', intro: 'i', highlights: [], sources: {} } as Partial<Brief>;
  const own = { ...base, images: { hero: '/img/site-01.webp', source: 'website' as const } };
  assert.ok(validateBrief(own).some((e) => e.includes('consent')));
  assert.deepEqual(validateBrief(own, { publish: false }), []);
  assert.deepEqual(validateBrief({ ...own, images: { ...own.images, consent: { by: 'Dono via WhatsApp', at: '2026-12-06', how: 'WhatsApp' } } }), []);
  assert.deepEqual(validateBrief({ ...base, images: { hero: '/img/ai-01.webp', source: 'ai' } }), []);
});

test('stock search parses Pexels/Pixabay and stock photos need no consent', async () => {
  const { parsePexels, parsePixabay } = await import('../scripts/stock.ts');
  const px = parsePexels({ photos: [{ url: 'https://www.pexels.com/photo/1', photographer: 'Ana', width: 4000, height: 3000, alt: 'mesa', src: { large2x: 'https://images.pexels.com/1.jpg' } }] });
  assert.equal(px[0].author, 'Ana'); assert.equal(px[0].provider, 'Pexels');
  const pb = parsePixabay({ hits: [{ pageURL: 'https://pixabay.com/p/2', user: 'Bo', imageWidth: 3000, imageHeight: 2000, tags: 'coffee', largeImageURL: 'https://pixabay.com/2.jpg' }] });
  assert.equal(pb[0].download, 'https://pixabay.com/2.jpg');
  const b = { slug: 'x', mode: 'preview', lang: 'pt-BR', category: 'cafe', name: 'X', tagline: 't', intro: 'i', highlights: [], sources: {},
    images: { hero: '/img/stock-01.webp', source: 'stock', credits: [{ file: '/img/stock-01.webp', author: 'Ana', url: 'https://www.pexels.com/photo/1', provider: 'Pexels' }] } } as Partial<Brief>;
  assert.deepEqual(validateBrief(b), []);
});

test('cashflow: budget per market, price test, revenue booking', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readFileSync } = await import('node:fs');
  const { recordCost, recordRevenue, budgetLeft, requireBudget, BudgetError, pickVariant, report } = await import('../scripts/cashflow.ts');
  const { fmt, price } = await import('../scripts/lib/pricing.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('scripts/schema.sql', 'utf8'));
  assert.equal(budgetLeft(db, 'DE'), 15000); // 300 € split 50/50
  recordCost(db, 'DE', 'brief', 1.2, '', 'letter-1');
  recordCost(db, 'DE', 'brief', 1.2, '', 'letter-1'); // same ref: booked once
  assert.equal(budgetLeft(db, 'DE'), 14880);
  assert.equal(budgetLeft(db, 'BR'), 15000);
  recordCost(db, 'DE', 'ads', 148);
  assert.throws(() => requireBudget(db, 'DE', 1.2), BudgetError); // hard stop, revenue never refills it automatically
  recordRevenue(db, 'DE', 49000, 'eur', 'cs_1');
  assert.throws(() => requireBudget(db, 'DE', 1.2), BudgetError);
  assert.match(report(db), /Break-even erreicht/);
  // price test: without Stripe links for B everyone gets A, and the choice is sticky
  db.prepare("INSERT INTO leads (id, place_id, slug, owner, market) VALUES (1, 'p1', 's1', 'noah', 'DE')").run();
  assert.equal(pickVariant(db, 1, 'DE'), 'A');
  assert.equal(pickVariant(db, 1, 'DE'), 'A');
  assert.equal(fmt('DE', 'basis'), '490 €');
  assert.ok(price('DE', 'basis', 'B').amount > price('DE', 'basis', 'A').amount);
});

test('factcheck: facts must be on the shop\'s own website', async () => {
  const { factcheck } = await import('../scripts/factcheck.ts');
  const raw = 'Mittwochs & Freitags 15 – 18 Uhr\nTränkestr. 15 Haigerseelbach\nmobil +49 151 42016936\nmail hallo@x.coffee\nRARE Burundi Izuba\n12,80 €';
  const b = { slug: 'x', mode: 'preview', lang: 'de', category: 'cafe', name: 'X', tagline: 't', intro: 'i', highlights: [], sources: {},
    phone: '+49 151 42016936', email: 'hallo@x.coffee', address: 'Tränkestr. 15, Haiger', hours: [{ days: 'Mi', time: '15–18 Uhr' }],
    menu: [{ section: 'Bohnen', items: [{ name: 'RARE Burundi Izuba', price: '12,80 €' }] }] } as Brief;
  assert.deepEqual(factcheck(b, raw), []);
  assert.equal(factcheck({ ...b, phone: '+49 151 99999999' }, raw).length, 1);
  assert.equal(factcheck({ ...b, menu: [{ section: 'Bohnen', items: [{ name: 'RARE Burundi Izuba', price: '9,90 €' }] }] }, raw).length, 1);
});

test('city search: stores only open shops, respects the per-search limit, trades map to the trades template', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readFileSync } = await import('node:fs');
  const { storePlaces } = await import('../scripts/places.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('scripts/schema.sql', 'utf8'));
  const p = (id: string, extra = {}) => ({ id, displayName: { text: `Laden ${id}` }, formattedAddress: 'Marktstr. 1, 57072 Siegen, Deutschland', ...extra });
  const r = storePlaces(db, [p('a'), p('b'), p('c', { businessStatus: 'CLOSED_PERMANENTLY' }), p('a')], { max: 1, dry: true, marketFromAddress: true });
  assert.equal(r.added, 1);   // limit of this search
  assert.equal(r.skipped, 1); // the closed shop
  assert.equal(toCategory('roofing_contractor'), 'trades');
  assert.equal(detectLocale({ address: 'Marktstr. 1, 57072 Siegen, Deutschland' }).market, 'DE'); // German shops get letters, not email
});
