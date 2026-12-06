---
name: lead-finden
description: Find local businesses via Google Places API (New) and store them in data/leads.db. Use when Noah asks to find leads/businesses in an area ("finde Restaurants in Boa Viagem").
---

# lead-finden

1. Read area + categories from the request; otherwise use `.env` (`SEARCH_CENTER_LAT/LNG`, `SEARCH_RADIUS_M`, `SEARCH_CATEGORIES`).
   Places types: restaurant, cafe, bakery, bar, hair_salon, beauty_salon, car_repair, dentist, … (Places API (New) table A).
2. Run with explicit overrides if needed:
   `SEARCH_CENTER_LAT=.. SEARCH_CENTER_LNG=.. npm run leads -- --category restaurant,cafe --max 20`
3. Report in German, one line per lead group: how many without website / only social / own site.

Rules
- Only the official API. Never open google.com/maps in a browser to collect data.
- Every call counts against `PLACES_MAX_CALLS_PER_DAY`. If the cap is hit, stop and say so.
- Skip businesses claimed by the partner (`data/shared/claimed.csv`). Commit + push that file after a run (`npm run daily -- --git` does it).
- No key yet? Test with `npm run leads -- --fixture tests/fixtures/places-recife.json`.
