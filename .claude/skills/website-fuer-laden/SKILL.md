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
Prints JSON: `slug`, Google match (if `GOOGLE_PLACES_API_KEY` set), website analysis (score, findings, email), path of the drafted `sites/<slug>/brief.json` and `research-raw.json` (text of their own site).
Read both files. Note which facts exist (address, phone, WhatsApp, hours, menu/services) and which are missing.

## 2. Ask exactly ONE AskUserQuestion call (max 4 questions)
Each question must stand alone (Noah may only see the dialog). Put the recommended option first with "(Empfohlen)".
1. **Aufbau** – "Welcher Seitenaufbau für <Name>?" options: Editorial (Restaurant/Bar: großer Name, 3 Bildkarten) · Gemütlich (Café/Bäckerei: Bogen-Bild, Karte) · Ruhig (Salon/Praxis/Laden: Termin zuerst) · Kräftig (Werkstatt/Handwerk: dunkel, Angebotsformular). Recommend by category.
2. **Farbe** – Branchen-Standard (Empfohlen) · Hell & warm · Dunkel & edel. ("Other" = Wunschfarbe, convert to hex.)
3. **Hauptknopf** – WhatsApp-Nachricht · Anrufen · Kontaktformular. If WhatsApp is chosen and no number is known, the option description says: "Nummer bitte unter Other eintragen".
4. **Fehlende Infos** – list what is missing in the question text (e.g. "Mir fehlen: WhatsApp, Öffnungszeiten, Speisekarte"). Options: "Platzhalter lassen (Empfohlen)" · "Nur Öffentliches von ihrer Website" · and "Other" = Noah types the facts.
Do not ask anything else later unless something is truly impossible.

## 3. Write the content (you are the copywriter + designer)
Edit `sites/<slug>/brief.json` (schema: `scripts/lib/brief.ts`):
- `design`: `{ layout: editorial|arch|split|bold, mode: light|dark, accent: "#rrggbb" }` from answers 1–2 (omit fields that stay default).
- `booking.kind` + `whatsapp` (digits with country code, BR = 55 + DDD + number) from answer 3.
- Facts from answer 4 / their own site, each with `sources.<field>` ("Noah <date>" or URL). Missing → leave out; the template shows tasteful placeholders.
- Own copy, specific to this business, PT-BR natural (EN for US): `tagline` (≤ 9 words), `intro` (1–2 sentences), `about` (2–3 sentences, editorial layout shows it as a big quote), exactly 3 `highlights`, `steps` for split/bold. No invented facts, no reviews, no awards, no years, no "o melhor".
- `city` = "Bairro · Cidade".

## 4. Build and check – never deliver unchecked
```
npm run build -- --slug <slug>
npm run check -- --slug <slug>
```
`check` must be ok: Lighthouse mobile ≥ 90, no broken links, no horizontal scroll at 390/1440, no JS errors.
Then LOOK at `sites/<slug>/check/mobile-top.png`, `mobile.png`, `desktop.png` yourself (Read tool) like a senior web designer:
- headline fits, no awkward line breaks or orphans, nothing cut off, buttons visible above the fold on mobile
- texts make sense for this business, no placeholder that looks broken, contrast ok
Fix brief/template and rebuild until it is good. Max 3 rounds.

## 5. Deliver
- If `CLOUDFLARE_API_TOKEN` is set: `npm run preview -- --slug <slug>` → noindex preview URL.
- Send Noah `mobile-top.png` + `desktop.png` with SendUserFile (status normal, display render).
- Answer in 2–4 short German lines: link (or "lokal unter sites/<slug>/dist"), what was filled in, what is still placeholder.

## Rules
- Preview stays `noindex` with the "Prévia" ribbon; real photos/logos only after the business agrees (CLAUDE.md rule 4).
- If the business is claimed by the partner (`new-site` exits with code 3): stop and tell Noah.
- Writing to the business is NOT part of this skill – that is `anschreiben` with approval.
