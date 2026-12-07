---
name: website-fuer-laden
description: Noah names one business ("mach eine Website für Bistrô X in Recife", a Google Maps link or their website) – ask ONE round of questions with AskUserQuestion, then research, build, quality-check and deliver a finished preview website. Use whenever Noah picks a specific shop/restaurant/salon himself.
---

# website-fuer-laden – one business, one question round, finished site

Goal: Noah gets a finished, checked preview website for the business he picked, with as few interruptions as possible. Speak German, short, results only.

## 1. Collect automatically first (no questions yet)
```
npm run new-site -- --name "<name>" --city "<city>" [--website <url>] [--category <places type>]
```
Add `--country XX` only if Noah names a country the address does not show.
Prints JSON:
- `slug`
- `locale`: country, market and site language, detected from where the shop is (Places country → address → phone → website ending). Write the copy in that `lang`. A shop in Germany/Austria/Switzerland gets German and is letters-only later.
- Google match (if `GOOGLE_PLACES_API_KEY` is set)
- Website analysis: score, findings, email
- `images`: photos taken from their current website, as WebP files in `sites/<slug>/public/img/`, plus the suggested brand colour `accent` and a contact sheet at `sites/<slug>/check/images-sheet.jpg`
- The path of the drafted `sites/<slug>/brief.json` and of `research-raw.json` (text of their own site)

Read the brief, `research-raw.json` and the contact sheet (Read tool). Note:
- which facts exist (address, phone, WhatsApp, hours, menu/services) and which are missing
- which photos are good enough: sharp, the food, the room or the work itself. Not: text graphics, people's faces close up, stock-looking photos.
If the website blocks the download or there are no photos, `images.found` is 0. That is fine.

## 2. Ask exactly ONE AskUserQuestion call (max 4 questions)
Each question must stand alone (Noah may only see the dialog). Put the recommended option first with "(Empfohlen)".
1. **Aufbau** – "Welcher Seitenaufbau für <Name>?" options: Editorial (Restaurant/Bar: großer Name, 3 Bildkarten) · Gemütlich (Café/Bäckerei: Bogen-Bild, Karte) · Ruhig (Salon/Praxis/Laden: Termin zuerst) · Kräftig (Werkstatt/Handwerk: dunkel, Angebotsformular). Recommend by category.
2. **Bilder** – say in the question how many usable photos were found on their website. Options:
   - "Ihre Fotos – Laden hat zugestimmt": public preview with their photos. Noah writes who agreed and how under Other, or in the option's follow-up.
   - "Ihre Fotos – nur zum Zeigen vor Ort": built with `--local`, no link, never deployed.
   - "Beispielfotos (KI oder Stock)": public, each image labelled. Higgsfield is used if it has credits, otherwise free stock photos from Pexels/Pixabay (licence allows commercial use).
   - "Ohne Fotos": typographic design.
   Recommend "nur zum Zeigen vor Ort" when photos were found and nothing is known about consent, otherwise "Ohne Fotos".
   Colour: use the brand colour `images.accent` from their site if it is suitable, otherwise the category default. Do not ask about colour; Noah can say "andere Farbe" afterwards.
3. **Hauptknopf** – WhatsApp-Nachricht · Anrufen · Kontaktformular. If WhatsApp is chosen and no number is known, the option description says: "Nummer bitte unter Other eintragen".
4. **Fehlende Infos** – list what is missing in the question text (e.g. "Mir fehlen: WhatsApp, Öffnungszeiten, Speisekarte"). Options: "Platzhalter lassen (Empfohlen)" · "Nur Öffentliches von ihrer Website" · and "Other" = Noah types the facts.
Do not ask anything else later unless something is truly impossible.

## 3. Write the content (you are the copywriter + designer)
Edit `sites/<slug>/brief.json` (schema: `scripts/lib/brief.ts`):
- `design`: `{ layout: editorial|arch|split|bold, mode: light|dark, accent: "#rrggbb" }` from answer 1 + brand colour (omit fields that stay default). Check that the accent has enough contrast; dark mode suits bars and evening places.
- `images` from answer 2 (schema `Images` in `scripts/lib/brief.ts`):
  - **their photos**: `{ hero, gallery: [...], source: "website", alt: { "/img/site-01.webp": "short own description" } }`. Put the best photo first: editorial uses photos 1–3 as the big tiles, the other layouts use photo 1 as hero, and the rest goes into the gallery (max 6).
  - **consent given**: add `consent: { by: "<who, e.g. Dono via WhatsApp>", at: "<YYYY-MM-DD>", how: "<how>" }`. Never invent consent. If Noah did not say who agreed, treat it as "nur vor Ort".
  - **Stock (when Higgsfield has 0 credits)**: needs `PEXELS_API_KEY` or `PIXABAY_API_KEY` in `.env`.
    - Run `npm run stock -- --slug <slug> --query "<english search, e.g. seafood restaurant interior>" --count 4 [--orientation portrait]`.
    - Look at each `public/img/stock-*.webp` and delete unsuitable ones: visible brands/logos, other shops' signs, close-up faces, anything that pretends to be this shop's own dish.
    - Set `images: { hero, gallery, source: "stock", credits: [{file, author, url, provider}] }`. The site labels each photo "Foto ilustrativa" and credits the authors in the footer.
    - No key → "Ohne Fotos" and tell Noah the free key would help.
  - **AI images (Higgsfield)**: call `mcp__Higgsfield__balance`. If credits are 0, use stock (above). Otherwise:
    - Generate max 4 images with `mcp__Higgsfield__generate_image` (model auto; editorial/arch 4:5, bold/split 3:2). Prompts are realistic photo style matching the category and city, with no text, no logos, no recognisable faces and no real brand.
    - Download them with curl into `sites/<slug>/ai-raw/` and run `npm run images -- --slug <slug> --import sites/<slug>/ai-raw --prefix ai`.
    - Set `source: "ai"`. The template labels every AI image automatically.
  - **without photos**: remove `images`.
- `booking.kind` + `whatsapp` (digits with country code, BR = 55 + DDD + number) from answer 3.
- Facts from answer 4 / their own site, each with `sources.<field>` ("Noah <date>" or URL). Missing → leave out; the template shows tasteful placeholders.
- Own copy, specific to this business, PT-BR natural (EN for US): `tagline` (≤ 9 words), `intro` (1–2 sentences), `about` (2–3 sentences, editorial layout shows it as a big quote), exactly 3 `highlights`, `steps` for split/bold. No invented facts, no reviews, no awards, no years, no "o melhor".
- `city` = "Bairro · Cidade".

## 3b. Design (signature-design is the standard)
Read `DESIGN.md` and the skill `signature-design`. Do NOT take the category preset as it is. Derive the look from the shop's own material (contact sheet, packaging, sign, room):
- `design.accent` + `design.palette` (bg, surface, ink, muted, line, deep, deepInk, accentInk) from their colours; check contrast.
- `design.fonts` `{display, body}`: keys of `templates/src/lib/fonts.ts` (install another fontsource package and add it there if the shop's world needs one). `design.displayWeight`, `design.radius`.
- `design.layout`: `shelf` when products are the point (roastery, shop: product photos per `menu[].items[].image` + `color`); otherwise editorial/arch/split/bold.
- `labels` so the wording fits the business (`menu: "Sortiment"`, `cta: "Bohnen bestellen"` …). `places` when there are several locations.
- Write a direction card for the shop into `DESIGN.md`.

## 3c. Material from the web (website, Google Maps, Instagram, Facebook)
- **Facts** (hours, address, products, prices) may be used from any public source; store the source per field. Their own website wins over social media.
- **Photos** from their website, Maps or social media belong to the shop or the photographer: use them only with `--local` (shown to Noah or in person). Public preview only with `images.consent`. Never scrape Google Maps (rule 3): Maps photos come via Places API or screenshots Noah sends.
- **Reviews**: use them to understand tone and strengths; never copy or quote them on the site, never invent any.
- Functions of the old site (shop, newsletter, cookie banner): list them for Noah. A shop stays linked to their existing shop. No cookie banner unless the new site sets cookies (it does not).

## 4. Build and check – never deliver unchecked
```
npm run build -- --slug <slug>            # add --local for "nur zum Zeigen vor Ort"
npm run check -- --slug <slug>
```
Then `npm run factcheck -- --slug <slug>` must be ✓ (every fact is on the shop's own site or has a human source).
`check` must be ok: Lighthouse mobile ≥ 90, no broken links, no horizontal scroll at 390/1440, no JS errors.
Then LOOK at `sites/<slug>/check/mobile-top.png`, `mobile.png`, `desktop.png` yourself (Read tool) like a senior web designer:
- headline fits, no awkward line breaks or orphans, nothing cut off, buttons visible above the fold on mobile
- texts make sense for this business, no placeholder that looks broken, contrast ok
Fix brief/template and rebuild until it is good. Max 3 rounds.

## 5. Deliver
- If `CLOUDFLARE_API_TOKEN` is set and the build is not local-only: `npm run preview -- --slug <slug>` → noindex preview URL. A local-only build cannot be deployed (deploy refuses it, rule 4). Then tell Noah to show the screenshots in person, and once the shop agrees, add the consent and deploy.
- For the phone: `npm run single-file -- --slug <slug>` → one offline HTML file. Before sending, open it in Playwright at 375 and 1280, confirm 0 broken images and click every link.
- Send Noah `mobile-top.png` + `desktop.png` with SendUserFile (status normal, display render).
- Answer in 2–4 short German lines: link (or "lokal unter sites/<slug>/dist"), what was filled in, what is still placeholder.

## Rules
- Preview stays `noindex` with the "Prévia" ribbon. The business's photos/logos are published only with recorded consent (`images.consent`); otherwise build local only (CLAUDE.md rule 4).
- Language/market come from the shop's location (`locale`). Never cold-email outside BR/US: those become letters.
- If the business is claimed by the partner (`new-site` exits with code 3): stop and tell Noah.
- Writing to the business is NOT part of this skill – that is `anschreiben` with approval.
