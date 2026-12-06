# Website-Maschine

System that finds local businesses, analyzes their web presence, builds a preview site, drafts compliant outreach, and after payment ships the final site.

## Communication
- With Noah: German, short, results only. Noah is not a developer.
- Code, repo, comments: English.
- Push back when something doesn't work or is legally risky – but check 3 approaches before saying "not possible".

## Hard rules (non-negotiable)
1. No secrets in chat, code, or commits. Everything in `.env` (gitignored). Humans enter values themselves.
2. Never ask customers for hosting passwords. We host; customer sets a DNS record or invites us as collaborator.
3. No Google Maps scraping. Only Google Places API (New) with own key. Store `place_id` indefinitely; other Places content only as short-lived cache (`places_fetched_at`).
4. No third-party content published without consent. Previews: own copy, AI images clearly marked as examples, or placeholders. Real logos/photos/texts only after consent. Previews are `noindex`, never linked publicly, deleted after 30 days.
5. No fake reviews, no invented imprint data. Imprint/privacy only from data the customer confirmed.
6. Sending only after approval. Phase 1 (first 2 weeks): every mail is a draft, a human clicks "send". Later optional auto with daily cap.

## Market rules
- DE/EU: NO cold email (§ 7 Abs. 2 Nr. 2 UWG, also B2B; contact forms count as email). Letters/postcards with QR code only.
- BR: email allowed under LGPD legitimate interest; business contacts only, unsubscribe link, honor opt-outs immediately. WhatsApp only with opt-in.
- US: CAN-SPAM – real sender, physical address, unsubscribe, no deceptive subject.
- Every mail: real sender, business name, address, unsubscribe link. Check `sperrliste` before every send (`isBlocked`).

## Pipeline status per lead
`gefunden → analysiert → vorschau_gebaut → entwurf → gesendet → geantwortet → bezahlt → live → uebergeben`
Side exits: `abgemeldet`, `kein_interesse`, `verworfen` (score < 60).

## Two people
- Each has own `.env` (`OWNER`, sender address) and own territory. Never contact a lead whose `owner` is someone else.
- Shared `sperrliste`.

## Cost caps
Respect `PLACES_MAX_CALLS_PER_DAY`, `MAX_LEADS_PER_DAY`, `MAX_PREVIEWS_PER_DAY`, `MAX_MAILS_PER_DAY` via `useQuota()` in `scripts/lib/db.ts`.

## Tech
- Node >= 22.18, TypeScript run directly by node (no build step), SQLite via `node:sqlite` at `data/leads.db`.
- Sites: Astro + Tailwind, one folder per lead in `sites/<slug>/`.
- Skills in `.claude/skills/`: lead-finden, analyse, recherche, website-bauen, anschreiben, abschluss.
