// Sending + reading mail via Microsoft Graph (Outlook/M365) or Gmail API. OAuth tokens only from .env.
import { config } from './config.ts';

export type Outgoing = { to: string; subject: string; text: string; html: string; inReplyTo?: string };
export type Incoming = { id: string; from: string; subject: string; text: string; receivedAt: string; inReplyTo?: string };

// ---------- Microsoft Graph (app permission Mail.Send + Mail.Read, admin consent) ----------
let msToken: { value: string; exp: number } | undefined;
async function graphToken(): Promise<string> {
  if (msToken && msToken.exp > Date.now() + 60000) return msToken.value;
  const { tenant, clientId, secret } = config.mail.ms;
  if (!tenant || !clientId || !secret) throw new Error('MS_TENANT_ID / MS_CLIENT_ID / MS_CLIENT_SECRET fehlen in .env');
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    body: new URLSearchParams({ client_id: clientId, client_secret: secret, scope: 'https://graph.microsoft.com/.default', grant_type: 'client_credentials' }),
  });
  const j = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!j.access_token) throw new Error(`Graph-Login fehlgeschlagen: ${j.error_description}`);
  msToken = { value: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return msToken.value;
}

async function graph(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(config.mail.fromAddress)}${path}`, {
    ...init, headers: { Authorization: `Bearer ${await graphToken()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`Graph ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res;
}

// ---------- Gmail (OAuth refresh token, scope gmail.send + gmail.readonly) ----------
let gToken: { value: string; exp: number } | undefined;
async function gmailToken(): Promise<string> {
  if (gToken && gToken.exp > Date.now() + 60000) return gToken.value;
  const { clientId, secret, refreshToken } = config.mail.gmail;
  if (!clientId || !secret || !refreshToken) throw new Error('GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET / GMAIL_REFRESH_TOKEN fehlen in .env');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: clientId, client_secret: secret, refresh_token: refreshToken, grant_type: 'refresh_token' }),
  });
  const j = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!j.access_token) throw new Error(`Gmail-Login fehlgeschlagen: ${j.error_description}`);
  gToken = { value: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return gToken.value;
}

function b64url(s: string | Buffer): string {
  return Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function buildMime(m: Outgoing, from: string): string {
  const boundary = `b${Date.now().toString(36)}`;
  const enc = (s: string) => `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`;
  return [
    `From: ${enc(config.mail.fromName || from)} <${from}>`,
    `To: ${m.to}`,
    `Subject: ${enc(m.subject)}`,
    'MIME-Version: 1.0',
    `List-Unsubscribe: <mailto:${from}?subject=SAIR>`,
    ...(m.inReplyTo ? [`In-Reply-To: ${m.inReplyTo}`, `References: ${m.inReplyTo}`] : []),
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', Buffer.from(m.text).toString('base64'),
    `--${boundary}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', Buffer.from(m.html).toString('base64'),
    `--${boundary}--`, '',
  ].join('\r\n');
}

/** Sends one mail. Returns provider message id (if known). */
export async function sendMail(m: Outgoing): Promise<string | undefined> {
  if (!config.mail.fromAddress) throw new Error('MAIL_FROM_ADDRESS fehlt in .env');
  if (config.mail.provider === 'gmail') {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${await gmailToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: b64url(buildMime(m, config.mail.fromAddress)) }),
    });
    if (!res.ok) throw new Error(`Gmail send: ${res.status} ${(await res.text()).slice(0, 300)}`);
    return ((await res.json()) as { id: string }).id;
  }
  await graph('/sendMail', {
    method: 'POST',
    body: JSON.stringify({
      message: {
        subject: m.subject,
        body: { contentType: 'HTML', content: m.html },
        toRecipients: [{ emailAddress: { address: m.to } }],
      },
      saveToSentItems: true,
    }),
  });
  return undefined; // Graph sendMail returns 202 without id
}

/** Inbox messages received since the given ISO time. */
export async function readInbox(sinceIso: string): Promise<Incoming[]> {
  if (config.mail.provider === 'gmail') {
    const after = Math.floor(new Date(sinceIso).getTime() / 1000);
    const tok = await gmailToken();
    const list = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(`in:inbox after:${after}`)}&maxResults=100`, { headers: { Authorization: `Bearer ${tok}` } });
    const ids = (((await list.json()) as { messages?: { id: string }[] }).messages ?? []).map((m) => m.id);
    const out: Incoming[] = [];
    for (const id of ids) {
      const r = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`, { headers: { Authorization: `Bearer ${tok}` } });
      const msg = (await r.json()) as GmailMsg;
      const h = (n: string) => msg.payload.headers.find((x) => x.name.toLowerCase() === n)?.value ?? '';
      out.push({ id, from: addr(h('from')), subject: h('subject'), text: gmailText(msg.payload), receivedAt: new Date(Number(msg.internalDate)).toISOString(), inReplyTo: h('in-reply-to') || undefined });
    }
    return out;
  }
  const res = await graph(`/mailFolders/inbox/messages?$filter=receivedDateTime ge ${sinceIso}&$select=id,from,subject,bodyPreview,body,receivedDateTime&$top=100`, {
    headers: { Prefer: 'outlook.body-content-type="text"' },
  });
  const j = (await res.json()) as { value: { id: string; from?: { emailAddress: { address: string } }; subject: string; body: { content: string }; receivedDateTime: string }[] };
  return j.value.map((m) => ({ id: m.id, from: (m.from?.emailAddress.address ?? '').toLowerCase(), subject: m.subject, text: m.body.content, receivedAt: m.receivedDateTime }));
}

type GmailPart = { mimeType: string; body?: { data?: string }; parts?: GmailPart[]; headers: { name: string; value: string }[] };
type GmailMsg = { internalDate: string; payload: GmailPart };
function gmailText(p: GmailPart): string {
  if (p.mimeType === 'text/plain' && p.body?.data) return Buffer.from(p.body.data, 'base64url').toString('utf8');
  for (const c of p.parts ?? []) { const t = gmailText(c); if (t) return t; }
  return '';
}
const addr = (s: string) => (s.match(/<([^>]+)>/)?.[1] ?? s).trim().toLowerCase();
