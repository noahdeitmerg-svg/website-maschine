---
name: abschluss
description: After payment, build the final site from customer-confirmed data, put it live via the customer's DNS change, prepare handover mail and invoice data. Use when a lead is bezahlt or Noah says a customer paid.
---

# abschluss

1. `npm run payments` (Stripe) marks paid leads. Reply drafts with Stripe links + form were created by `npm run inbox` on "SIM".
2. Fill `sites/<slug>/customer.json` from the customer form (template `templates/customer.example.json`). Only what the customer gave/confirmed: legal name, CNPJ, address, email, domain, real menu/hours/photos (`imagesConsent: true` only if they sent/approved photos; put them in `sites/<slug>/public/img/`).
3. `npm run finalize -- --slug <slug>` → final build (indexable, privacy policy from confirmed data, schema.org), quality gate, deploy to project `s-<slug>`, Cloudflare zone + domain, `sites/<slug>/dns-anleitung.md`, handover mail draft, `sites/<slug>/rechnung.json`, preview deleted.
4. Before telling the customer to switch nameservers: check in Cloudflare that their MX/TXT records (email!) were imported.
5. `npm run finalize -- --slug <slug> --check-domain` until `active` → status `live`. Approve + send the handover mail → `uebergeben`.

Rules
- Never ask for hosting/registrar passwords. Alternatives: they invite us as a user, or `--zip` for self-upload.
- Privacy policy is a template – say "keine Rechtsberatung" to Noah; for clinics/health data recommend a lawyer check.
- Invoice: data only. Tax treatment (Brazil vs. Kleingewerbe DE) is Noah's + Steuerberater's decision.
