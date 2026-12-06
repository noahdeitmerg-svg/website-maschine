// Rule-based reply classification (PT/EN/DE). Unsure -> "frage" so a human always looks at it.
export type Klass = 'ja' | 'frage' | 'nein' | 'abmelden';

/** Removes quoted previous mails so only the new reply is classified. */
export function stripQuoted(text: string): string {
  const cut = text.search(/\n\s*(>|-{2,}\s*Original|Em .{5,80} escreveu:|On .{5,80} wrote:|Am .{5,80} schrieb|De: |From: |Von: )/i);
  return (cut > 0 ? text.slice(0, cut) : text).trim();
}

export function classify(subject: string, body: string): Klass {
  const t = `${subject}\n${stripQuoted(body)}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const own = stripQuoted(body).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/\b(sair|descadastr|remov(a|er|am)|nao (me )?(envie|mande)|unsubscribe|stop|remove me|abmelden|austragen|keine (e-?mails|post))\b/.test(t)) return 'abmelden';
  if (/\b(nao (tenho|temos)? ?interesse|sem interesse|nao,? obrigad|no thanks|not interested|kein interesse|nein danke|ja temos site|already have)\b/.test(own)) return 'nein';
  const short = own.replace(/[^a-z ]/g, ' ').trim();
  const yes = /^(sim|si|yes|yep|ja|claro|quero|pode ser|bora|ok|okay|tenho interesse|temos interesse|interested|gerne)\b/.test(short)
    || /\b(tenho interesse|temos interesse|quero (sim|o site)|vamos fazer|pode mandar|i'?m interested|let'?s do it|interessiert)\b/.test(own);
  if (yes && !/\?/.test(own)) return 'ja';
  return 'frage';
}
