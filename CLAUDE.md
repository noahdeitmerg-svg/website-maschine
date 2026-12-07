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
4. No third-party content published without consent. Previews: own copy, AI images clearly marked as examples, or placeholders. Real logos/photos/texts only after consent (`images.consent` in brief; without it `build --local`, deploy refuses). Previews are `noindex`, never linked publicly, deleted after 30 days.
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
- One Astro + Tailwind project in `templates/` renders every site from `sites/<slug>/brief.json` (schema `scripts/lib/brief.ts`).
- Scripts in `scripts/` (see README "Befehle"); `npm run daily` runs the pipeline; `npm run dashboard` = "Vitrine Zentrale" (city search → build → review with wishes in `sites/<slug>/wuensche.md` → offer draft, plus approval UI); `npm run server` = dashboard + schedule for 24/7 (Docker: `compose.yml`, `docs/server.md`; public dashboard requires `DASHBOARD_PASSWORD`).
- Skills in `.claude/skills/`: lead-finden, analyse, recherche, website-bauen, anschreiben, abschluss, website-fuer-laden (one shop → one AskUserQuestion → finished, checked site).
- Before committing: `npm test` and `npm run typecheck` must pass.

## Known limits
- Leads without own website rarely have a public email → no cold mail possible; they land in dashboard "Ohne E-Mail" (visit/call). This is most of the "no website" group.
- Stripe is polled (`npm run payments`), no public webhook needed. `handleEvent` in payments.ts exists for a hosted setup.
- `.br` apex domains need the nameserver route (Registro.br has no apex forwarding).

## Locale
- Market + site language come from the shop's location (`scripts/lib/locale.ts`), not from `.env MARKET` (that is only the fallback). Cold email only for BR/US; every other market gets letters.

## Decisions (Noah, 2026-12-06)
- First market: BR. Test area: Recife, Boa Viagem – restaurants/cafés.
- Data source: hybrid. Google Places only to discover (store `place_id` + website URL as pointer). Name/address/phone/email are taken from the business's own website/imprint and stored with source. Places-derived fields in `leads` are cache only and must be cleared after 30 days (`places_fetched_at`).
- Hosting: Cloudflare Pages.

## Design
Für jede Gestaltung gilt der Skill `signature-design` (`C:\Users\noahd\.claude\skills\signature-design\SKILL.md`), Rangordnung siehe Abschnitt 0. Direction-Karten stehen in `DESIGN.md`. Pflicht vor "fertig": jede Seite und jeden Link rendern und im Browser prüfen (Bilder laden, Links funktionieren).
