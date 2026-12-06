# Handover to the local Claude Code chat (2026-12-06)

Paste this into the new local chat (Claude app → Code → local → folder `Documents\website-maschine`):

---
You take over the Website-Maschine (this repo, read CLAUDE.md first). The previous chat ran in the cloud and could not reach real websites. You run locally on Noah's Windows PC (PowerShell available).

**State: everything is built, tested and pushed to `main`.**
- Pipeline: find, analyse, brief, build, check, preview, outreach, inbox, payments, finalize, purge, daily, dashboard. `npm run server` runs it 24/7 (Docker, `docs/server.md`).
- Templates: 4 layouts (editorial/arch/split/bold) × 9 categories. Demos: `npm run demo`, Lighthouse 100/96/100.
- Skill `website-fuer-laden`: one shop → one AskUserQuestion → finished, checked site.
- Photos: `npm run images`. The shop's own photos go public only with `images.consent`; without it, `build --local` only, and deploy refuses. AI images (Higgsfield) are labelled.
- Language/market come from the shop's location (`scripts/lib/locale.ts`). Cold email only for BR/US; everywhere else letters.
- Tests: `npm test` (11 pass), `npm run typecheck`.

**First do:**
1. If not done yet: `powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1`. The setup was never run on Windows before. Fix whatever breaks (paths, spawn, Playwright), then commit and push.
2. Run `npm run demo -- --only cafe` and confirm it works on Windows.
3. First real trial: ask Noah for a shop (name + city + website link), then follow `.claude/skills/website-fuer-laden/SKILL.md` exactly.

**Open / needs Noah (he enters values himself in `.env`, never in chat):**
- `GOOGLE_PLACES_API_KEY`, `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`, mail (Graph or Gmail), Stripe keys + payment links, `BUSINESS_NAME`/`BUSINESS_ADDRESS`. Steps are in the README.
- Higgsfield has 0 credits → fallback is free stock photos (`npm run stock`, Pexels/Pixabay). Noah should create a free `PEXELS_API_KEY` (pexels.com/api) and enter it in `.env`. Never use random images from the web (copyright).
- 24/7 server: not rented yet (`docs/server.md`).

**Speak German with Noah: short, simple, results only. He is not a developer.**
---
