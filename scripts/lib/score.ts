// Website-need score 0..100. Higher = the business needs a new website more.
export type Signals = {
  websiteKind: 'none' | 'social' | 'own';
  reachable?: boolean;
  https?: boolean;
  viewport?: boolean;          // mobile meta viewport present
  mobileOverflow?: boolean;    // horizontal scroll at 390px
  perf?: number | null;        // lighthouse 0..100
  seo?: number | null;
  hasMenuOrServices?: boolean; // menu as HTML (not only PDF/image)
  menuOnlyPdf?: boolean;
  hasContact?: boolean;        // tel:/wa.me/form
  hasPrivacyOrImprint?: boolean;
  copyrightYear?: number | null;
  legacyMarkup?: boolean;      // <marquee>, <font>, table layout
  reviewIssues?: string[];
};

export type Finding = { key: string; weight: number; pt: string; en: string; de: string };

const F = (key: string, weight: number, pt: string, en: string, de: string): Finding => ({ key, weight, pt, en, de });

export function scoreSite(s: Signals, now = new Date().getFullYear()): { score: number; findings: Finding[] } {
  const f: Finding[] = [];
  if (s.websiteKind === 'none') {
    f.push(F('no_site', 90, 'não tem site próprio – quem procura no Google não encontra cardápio, horários nem reservas',
      'has no website of its own – people searching on Google find no menu, hours or booking', 'hat keine eigene Website'));
  } else if (s.websiteKind === 'social') {
    f.push(F('social_only', 75, 'depende só do Instagram – no Google não aparece um site com cardápio e contato',
      'relies only on social media – there is no website with menu and contact on Google', 'nur Social Media, keine Website'));
  } else if (s.reachable === false) {
    f.push(F('down', 85, 'o site não abre no momento', 'the website currently does not load', 'Website lädt nicht'));
  } else {
    if (s.https === false) f.push(F('no_https', 15, 'o navegador mostra o site como "não seguro" (sem HTTPS)', 'browsers show the site as "not secure" (no HTTPS)', 'kein HTTPS'));
    if (s.viewport === false || s.mobileOverflow) f.push(F('not_mobile', 25, 'no celular o site fica pequeno ou cortado', 'on phones the site is tiny or cut off', 'nicht handyfreundlich'));
    if (s.perf != null && s.perf < 50) f.push(F('slow', 12, 'o site demora para carregar no celular', 'the site loads slowly on phones', 'langsam'));
    if (s.seo != null && s.seo < 70) f.push(F('seo', 8, 'o Google tem dificuldade para entender o site', 'Google has trouble understanding the site', 'schwache SEO-Grundlagen'));
    if (s.menuOnlyPdf) f.push(F('menu_pdf', 12, 'o cardápio está só em PDF – ruim de ler no celular', 'the menu is only a PDF – hard to read on phones', 'Speisekarte nur als PDF'));
    else if (s.hasMenuOrServices === false) f.push(F('no_menu', 15, 'o cardápio não está no site', 'the menu is not on the website', 'keine Speisekarte online'));
    if (s.hasContact === false) f.push(F('no_contact', 12, 'não há botão para ligar, chamar no WhatsApp ou reservar', 'there is no tap-to-call, WhatsApp or booking button', 'kein Kontakt-/Reservierungsweg'));
    if (s.hasPrivacyOrImprint === false) f.push(F('no_privacy', 6, 'falta a política de privacidade (LGPD)', 'there is no privacy policy', 'kein Impressum/Datenschutz'));
    if (s.copyrightYear && now - s.copyrightYear >= 4) f.push(F('outdated', 10, `o site parece parado desde ${s.copyrightYear}`, `the site looks unchanged since ${s.copyrightYear}`, `veraltet seit ${s.copyrightYear}`));
    if (s.legacyMarkup) f.push(F('legacy', 15, 'o visual está bem antigo', 'the design looks very dated', 'veraltetes Design'));
  }
  for (const r of s.reviewIssues ?? []) {
    f.push(F(`review_${r}`, 4, REVIEW_TEXT[r]?.pt ?? r, REVIEW_TEXT[r]?.en ?? r, r));
  }
  const score = Math.min(100, Math.round(f.reduce((a, x) => a + x.weight, 0)));
  return { score, findings: f.sort((a, b) => b.weight - a.weight) };
}

export const REVIEW_TEXT: Record<string, { pt: string; en: string }> = {
  hours: { pt: 'clientes comentam horários errados no Google', en: 'reviewers mention wrong opening hours' },
  menu: { pt: 'clientes perguntam pelo cardápio nas avaliações', en: 'reviewers ask about the menu' },
  phone: { pt: 'clientes dizem que não conseguem falar por telefone', en: 'reviewers say nobody answers the phone' },
  booking: { pt: 'clientes querem reservar e não sabem como', en: "reviewers want to book but don't know how" },
};

const REVIEW_PATTERNS: Record<string, RegExp> = {
  hours: /hor[aá]rio|estava fechad|opening hours|wrong hours|closed when|öffnungszeit/i,
  menu: /card[aá]pio|menu online|no menu|speisekarte/i,
  phone: /n[aã]o atende|ningu[eé]m atende|no one answer|never answer|didn't answer|nicht erreichbar/i,
  booking: /reserv|booking|book a table/i,
};

/** Map raw review texts to issue keys. Only the keys are stored – never the review text. */
export function reviewIssues(texts: string[]): string[] {
  const hits = new Set<string>();
  for (const t of texts) for (const [k, re] of Object.entries(REVIEW_PATTERNS)) if (re.test(t)) hits.add(k);
  return [...hits];
}
