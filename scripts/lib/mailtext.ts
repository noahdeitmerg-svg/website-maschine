// Outreach texts per market. Short, personal, concrete. Every mail: real sender, business, address, opt-out.
import { config } from './config.ts';
import type { Finding } from './score.ts';
import { escapeHtml } from './util.ts';
import { fmt, link as stripeLink, type Variant } from './pricing.ts';

export type MailInput = { name: string; findings: Finding[]; previewUrl: string; lang: 'pt-BR' | 'en'; price?: string };
export type MailText = { subject: string; text: string; html: string };

const money = (n: number) => (config.prices.currency === 'BRL' ? `R$ ${n.toLocaleString('pt-BR')}` : `${config.prices.currency} ${n}`);

function footer(lang: MailInput['lang']): string[] {
  const b = config.business;
  const id = [b.name, b.address].filter(Boolean).join(' · ');
  return lang === 'pt-BR'
    ? ['—', id, ...(b.website ? [b.website] : []), '', 'Você recebeu este e-mail porque o contato comercial de vocês está publicado no site da empresa. Não quer receber mais? Responda "SAIR" e removemos o endereço na hora.']
    : ['—', id, ...(b.website ? [b.website] : []), '', 'You got this email because your business contact is published on your website. Reply "STOP" and we remove your address right away.'];
}

export function firstMail(m: MailInput): MailText {
  const [a, b] = m.findings.filter((f) => !f.key.startsWith('review_')).concat(m.findings).slice(0, 2);
  const who = config.mail.fromName || config.business.name;
  const lines = m.lang === 'pt-BR' ? [
    `Olá, equipe do ${m.name}!`,
    '',
    `Meu nome é ${who}. Dei uma olhada na presença de vocês na internet e notei duas coisas:`,
    `• ${cap(a?.pt ?? '')}`,
    ...(b && b !== a ? [`• ${cap(b.pt)}`] : []),
    '',
    'Por isso montei, sem compromisso, uma prévia de como poderia ficar um site novo para vocês (abra no celular):',
    m.previewUrl,
    '',
    `Se gostarem, eu coloco o cardápio, as fotos e as informações reais de vocês e deixo no ar em poucos dias. Valor único a partir de ${m.price ?? money(config.prices.basis)}, sem mensalidade obrigatória.`,
    '',
    'É só responder "SIM" que eu explico os próximos passos.',
    '',
    'Abraço,',
    who,
    ...footer(m.lang),
  ] : [
    `Hi ${m.name} team,`,
    '',
    `I'm ${who}. I looked at how ${m.name} shows up online and noticed two things:`,
    `• ${cap(a?.en ?? '')}`,
    ...(b && b !== a ? [`• ${cap(b.en)}`] : []),
    '',
    'So I put together a free preview of what a new website could look like (best on your phone):',
    m.previewUrl,
    '',
    `If you like it, I'll add your real menu, photos and details and have it live within days. One-time price from ${m.price ?? money(config.prices.basis)}, no mandatory monthly fee.`,
    '',
    'Just reply "YES" and I\'ll send the next steps.',
    '',
    'Best,',
    who,
    ...footer(m.lang),
  ];
  const subject = m.lang === 'pt-BR' ? `Uma ideia de site para o ${m.name}` : `A website idea for ${m.name}`;
  return { subject, text: lines.join('\n'), html: toHtml(lines) };
}

export function followUp(m: MailInput): MailText {
  const who = config.mail.fromName || config.business.name;
  const lines = m.lang === 'pt-BR' ? [
    'Olá!',
    '',
    `Só passando para saber se vocês viram a prévia do site do ${m.name}:`,
    m.previewUrl,
    '',
    'Se não for o momento, sem problema – é só avisar e eu não escrevo mais.',
    '',
    who,
    ...footer(m.lang),
  ] : [
    'Hi again,',
    '',
    `Just checking whether you saw the website preview for ${m.name}:`,
    m.previewUrl,
    '',
    "If now isn't the time, no problem – just say so and I won't write again.",
    '',
    who,
    ...footer(m.lang),
  ];
  const subject = m.lang === 'pt-BR' ? `Re: Uma ideia de site para o ${m.name}` : `Re: A website idea for ${m.name}`;
  return { subject, text: lines.join('\n'), html: toHtml(lines) };
}

export function yesReply(m: { name: string; lang: 'pt-BR' | 'en' | 'de'; slug: string; market?: string; variant?: Variant }): MailText {
  const mk = m.market ?? (m.lang === 'de' ? 'DE' : m.lang === 'en' ? 'US' : 'BR');
  const v = m.variant ?? 'A';
  const P = (k: 'basis' | 'plus' | 'pro') => fmt(mk, k, v);
  const who = config.mail.fromName || config.business.name;
  const withRef = (u: string) => (u ? `${u}${u.includes('?') ? '&' : '?'}client_reference_id=${m.slug}` : '(link)');
  const legacy = { basis: config.stripe.links.basis, plus: config.stripe.links.plus, pro: config.stripe.links.pro };
  const S = (k: 'basis' | 'plus' | 'pro') => withRef(stripeLink(mk, k, v) || (mk === 'BR' && v === 'A' ? legacy[k] : ''));
  const form = config.formUrl ? `${config.formUrl}${config.formUrl.includes('?') ? '&' : '?'}lead=${m.slug}` : '(formulário)';
  const lines = m.lang === 'de' ? [
    'Das freut mich!',
    '',
    'So geht es weiter:',
    '1. Paket wählen und sicher per Stripe zahlen (Karte, SEPA, Klarna je nach Verfügbarkeit):',
    `   • Basis – ${P('basis')}: die Vorschau-Website mit Ihren echten Inhalten`,
    `   ${S('basis')}`,
    `   • Plus – ${P('plus')}: zusätzlich eigene Domain, Anfrageformular und 3 Korrekturrunden`,
    `   ${S('plus')}`,
    `   • Pro – ${P('pro')}: zusätzlich zweisprachig und SEO-Grundlagen`,
    `   ${S('pro')}`,
    `2. Kurzes Formular ausfüllen (Firmendaten, Logo, Fotos, Wunschdomain): ${form}`,
    '3. Nach wenigen Tagen erhalten Sie die fertige Website zur Freigabe, dann geht sie online.',
    '',
    'Ich brauche keine Passwörter von Ihnen. Bei einer eigenen Domain schicke ich eine 2-Minuten-Anleitung.',
    '',
    who,
  ] : m.lang === 'pt-BR' ? [
    'Que bom! 🙂',
    '',
    'Funciona assim:',
    `1. Escolha o pacote e pague com cartão ou Pix pelo link seguro (Stripe):`,
    `   • Básico – ${P('basis')}: o site da prévia com os dados reais de vocês`,
    `   ${S('basis')}`,
    `   • Plus – ${P('plus')}: + domínio próprio, formulário de reservas e 3 rodadas de ajustes`,
    `   ${S('plus')}`,
    `   • Pro – ${P('pro')}: + português/inglês, reservas online e SEO básico`,
    `   ${S('pro')}`,
    `2. Preencha este formulário curto (dados da empresa, logo, fotos, domínio desejado): ${form}`,
    '3. Em poucos dias envio o site final para vocês aprovarem e coloco no ar.',
    '',
    'Não preciso de nenhuma senha de vocês – se tiverem domínio, mando um passo a passo de 2 minutos.',
    '',
    'Qualquer dúvida, é só responder.',
    who,
  ] : [
    'Great!',
    '',
    'How it works:',
    `1. Pick a package and pay securely (Stripe):`,
    `   • Basic – ${P('basis')}: ${S('basis')}`,
    `   • Plus – ${P('plus')} (own domain, booking form, 3 revision rounds): ${S('plus')}`,
    `   • Pro – ${P('pro')} (bilingual, online booking, SEO basics): ${S('pro')}`,
    `2. Fill in this short form (business details, logo, photos, domain): ${form}`,
    '3. Within days you get the final site to approve, then it goes live.',
    '',
    "I never need any password from you – if you have a domain, I'll send a 2-minute guide.",
    who,
  ];
  return { subject: m.lang === 'de' ? `Nächste Schritte – Website für ${m.name}` : m.lang === 'pt-BR' ? `Próximos passos – site do ${m.name}` : `Next steps – ${m.name} website`, text: lines.join('\n'), html: toHtml(lines) };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function toHtml(lines: string[]): string {
  const body = lines.map((l) => {
    const e = escapeHtml(l).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
    return l === '' ? '<br>' : `<div>${e}</div>`;
  }).join('\n');
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#222">${body}</div>`;
}
