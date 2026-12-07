---
name: recherche
description: Turn analysed leads into a strong sites/<slug>/brief.json (copy, menu, highlights, hours) with a source per fact. Use before building a preview, or when asked to improve a preview's content.
---

# recherche

0. If `sites/<slug>/wuensche.md` exists (change requests / customer wishes entered in the dashboard under „Ansehen und prüfen“), apply them to the brief first. Facts in there count as source "Noah <date>" only if Noah wrote them; customer facts still need the customer's confirmation (rule 5).
1. `npm run brief` creates a draft `sites/<slug>/brief.json` (schema: `scripts/lib/brief.ts`). It never invents facts.
2. Improve it by hand (you, Claude):
   - Read `sites/<slug>/research-raw.json` (text of their own website) and the lead row.
   - `tagline`, `intro`, `about`, `highlights` (exactly 3): **our own words**, specific to this business (cuisine, neighbourhood, what makes it different). PT-BR natural, short, no clichés ("o melhor", "qualidade e excelência"). Never copy their texts verbatim.
   - Facts (address, phone, hours, menu items, prices, WhatsApp): only from a real source; put the URL into `sources.<field>`. Missing → leave out. Never invent dishes, prices, years, awards or reviews.
   - Menu from their site → keep `menuNote` "Itens e valores retirados do site atual – a confirmar."
   - `city`: neighbourhood + city, e.g. "Boa Viagem · Recife".
   - `booking.kind`: whatsapp if a WhatsApp number is published, else phone, else form.
3. Validate: `node -e` is not needed – `npm run build -- --slug <slug>` refuses invalid briefs and lists the problems.

Images (optional, better conversion): generate 1 hero + 3 gallery images with the Higgsfield MCP tools in the style of the category (no people's faces, no logos, no text), download into `sites/<slug>/ai-raw/`, run `npm run images -- --slug <slug> --import sites/<slug>/ai-raw --prefix ai`, set `images.hero`/`images.gallery` and `images.source: "ai"`. Every AI image then carries a visible label. The business's own photos (`npm run images -- --slug <slug>` collects them from their site) go public only with `images.consent`; without it, `build --local` only.
