---
name: anschreiben
description: Create outreach drafts per market (PT-BR/EN email, DE letter with QR), handle approval and sending. Use when asked to write to leads, send mails, or prepare letters.
---

# anschreiben

- Drafts: `npm run outreach -- draft` (first mails), `npm run outreach -- followups` (one follow-up after 4 days, then never again)
- Review: dashboard `npm run dashboard` → "Freigabe" (edit text, approve, reject, block). CLI: `npm run outreach -- list`
- Send approved: dashboard button or `npm run outreach -- send`

Hard rules
- Phase 1 (until `PHASE1_UNTIL`): only mails a human approved are sent. Do not approve on Noah's behalf unless he explicitly says "freigeben" for those mails.
- DE: never email. Letters (`sites/<slug>/brief-de.pdf`) are printed and posted by a human.
- Every mail has: real sender name, business name + address (`BUSINESS_NAME`, `BUSINESS_ADDRESS`), "reply SAIR/STOP" opt-out. If those env values are empty, do not send – tell Noah.
- Check sperrliste (automatic in `send`). Respect `MAX_MAILS_PER_DAY`.
- Tone: 2 concrete findings from the analysis, preview link, price, "responda SIM". No exaggeration, no false urgency, no fake personal claims ("I ate there last week").
