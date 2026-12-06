---
name: website-bauen
description: Build, quality-check and deploy a noindex preview site for a lead from sites/<slug>/brief.json with the Astro + Tailwind template. Use when asked to build/show/deploy a preview or to change the design.
---

# website-bauen

- Build only: `npm run build -- --slug <slug>` → `sites/<slug>/dist`
- Check: `npm run check -- --slug <slug>` → Lighthouse mobile ≥ 90, no broken links, no horizontal scroll at 390/1440, no JS errors, screenshots in `sites/<slug>/check/`
- Build + check + deploy + DB: `npm run preview -- --slug <slug>` (Cloudflare Pages project `v-<slug>-<random>`, URL stored in `previews`)
- Look at `check/mobile-top.png` and `check/desktop.png` yourself before telling Noah it is done.

Template: `templates/` (one Astro project for all sites). Themes per category in `templates/src/lib/themes.ts` (restaurant, cafe, bakery, bar, salon, workshop, clinic, shop, trades), texts in `templates/src/lib/i18n.ts`. Demo: `npm run demo` (`templates/demo/brief.json`).

Rules
- Preview = `noindex` meta + `X-Robots-Tag` + `robots.txt Disallow` + visible "Prévia" ribbon. Never remove these for previews.
- Fonts are self-hosted, map loads only on click (speed + LGPD). Keep it that way.
- Design changes: change the template, rebuild the demo, compare screenshots at 390 and 1440, run `npm test`.
