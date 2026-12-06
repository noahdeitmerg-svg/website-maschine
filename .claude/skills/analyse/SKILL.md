---
name: analyse
description: Analyse a lead's website and Google reviews, take screenshots, run Lighthouse and compute the 0-100 website-need score. Use after lead-finden or when asked to check a business's website.
---

# analyse

`npm run analyse` (all new leads of this owner) or `npm run analyse -- --slug <slug>`.

What it does: Playwright at 390 px + 1440 px (screenshots in `sites/<slug>/analysis/`), HTTPS, viewport, menu (HTML vs only PDF), contact buttons, privacy page, copyright year, legacy markup, Lighthouse mobile, up to 5 Google reviews mapped to issue keys (review text is never stored), contact email from the business's own pages.

Score ≥ `MIN_SCORE` (60) → `analysiert`, else `verworfen`.

Rules
- Email only if it is printed on the business's own website/imprint. Never guess (info@…), never take it from Instagram (scraping is against their terms).
- Leads without email stay in the dashboard tab "Ohne E-Mail" (visit or call; WhatsApp only after they wrote first).
- Report: count per result, the top 3 by score with their 2 main findings.
