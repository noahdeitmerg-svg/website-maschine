# Website-Maschine

Findet lokale Betriebe mit schwacher oder fehlender Website, baut eine Vorschau-Website, schreibt sie rechtssicher an und schaltet nach Zahlung die fertige Seite live.

```
Leads finden → Analyse/Score → Briefing → Vorschau (Cloudflare) → Mail-Entwurf → Freigabe (Mensch) → Versand
→ Antwort lesen → „SIM“: Zahlungslink + Formular → Stripe bezahlt → finale Seite + Domain → Übergabe
```

## Einrichten – 10 Schritte (für Noah und Kollegen)

1. **Node.js 22.18 oder neuer** installieren (nodejs.org, „LTS“). Git installieren.
2. Repo klonen: `git clone <repo-url> && cd website-maschine`
3. `npm install` und einmal `npx playwright install chromium`
4. `.env.example` nach `.env` kopieren. **Werte trägst du selbst ein – nie in Chat, Code oder Git.**
   - `OWNER` = `noah` bzw. `partner` (jeder seinen eigenen Namen), `MARKET=BR`
   - Eigenes Gebiet in `SEARCH_CENTER_LAT/LNG` (absprechen, damit ihr euch nicht überschneidet)
5. **Google Places**: console.cloud.google.com → Projekt → „Places API (New)“ aktivieren → API-Schlüssel erstellen, auf „Places API (New)“ beschränken → **Budget-Alarm** setzen → `GOOGLE_PLACES_API_KEY`.
6. **Cloudflare** (kostenlos): Konto → Account-ID kopieren → API-Token mit Rechten *Cloudflare Pages: Edit*, *Zone: Edit*, *DNS: Edit* → `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`.
7. **Akquise-Postfach** (eigene Domain nur dafür, nicht die Hauptdomain): SPF, DKIM, DMARC beim Anbieter einrichten, 2–3 Wochen aufwärmen (täglich ein paar echte Mails). Dann Zugang:
   - Outlook/M365: Azure App-Registrierung mit Anwendungsrecht `Mail.Send` + `Mail.Read` (Admin-Zustimmung) → `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`
   - oder Gmail: OAuth-Client + Refresh-Token (Scopes gmail.send, gmail.readonly) → `GMAIL_*`, `MAIL_PROVIDER=gmail`
   - `MAIL_FROM_NAME`, `MAIL_FROM_ADDRESS`, `BUSINESS_NAME`, `BUSINESS_ADDRESS` (Pflicht in jeder Mail)
8. **Stripe**: 3 Payment Links (Básico/Plus/Pro, Karte + Pix) → `STRIPE_LINK_*`; Secret Key (am besten „Restricted Key“ nur mit Lesen auf Checkout Sessions) → `STRIPE_SECRET_KEY`. **Tally**-Formular (Firmenname, CNPJ, Adresse, E-Mail, Domain, Logo/Fotos, Wünsche; verstecktes Feld `lead`) → `CUSTOMER_FORM_URL`.
9. Testen ohne echte Schlüssel: `npm test` (muss grün sein), `npm run demo` (Beispiel-Website in `templates/demo/dist`).
10. Erster echter Lauf: `npm run daily -- --git`, dann `npm run dashboard` → http://127.0.0.1:4321 → „Freigabe“ → Mails lesen, freigeben, senden.

**Lokal auf Windows:** siehe [docs/lokal-windows.md](docs/lokal-windows.md).

**24/7 auf einem Server (empfohlen):** siehe [docs/server.md](docs/server.md) – `docker compose up -d --build`, Dashboard mit Login von überall.

Täglich automatisch am eigenen PC: Mac/Linux `crontab -e` → `30 9 * * 1-5 cd /pfad/website-maschine && npm run daily -- --git >> data/runs/cron.log 2>&1`; Windows: Aufgabenplanung → „npm run daily -- --git“ im Repo-Ordner.

## Befehle

| Befehl | Was |
|---|---|
| `npm run leads` | Betriebe über Places API finden |
| `npm run analyse` | Website/Bewertungen prüfen, Score, E-Mail suchen |
| `npm run brief` | Inhalte für die Vorschau entwerfen (`sites/<slug>/brief.json`) |
| `npm run preview` | Bauen + Qualitäts-Check + Vorschau online |
| `npm run outreach -- draft / followups / list / send` | Mails |
| `npm run inbox` | Antworten lesen + sortieren |
| `npm run payments` | Stripe-Zahlungen abholen |
| `npm run finalize -- --slug x` | Fertige Seite live + DNS-Anleitung + Übergabe |
| `npm run purge` | Vorschauen > 30 Tage löschen, Google-Cache leeren |
| `npm run daily` | Alles oben in Reihenfolge, mit Tageslimits |
| `npm run dashboard` | „Vitrine Zentrale“ im Browser: „Neu suchen“ (Stadt + Branche → Läden → Website bauen → prüfen, Wünsche eintragen → Angebot als Entwurf), „Läuft gerade“ mit Fortschritt, Statusleiste pro Laden, Übersicht mit „Tageslauf jetzt starten“, Freigabe, Geld, Einrichtung (Checkliste, was noch fehlt) |
| `npm run server` | Dashboard + Zeitplan 24/7 (für den Server) |
| `npm run images -- --slug x` | Fotos + Markenfarbe von der bisherigen Website holen |
| `npm run stock -- --slug x --query "..."` | Kostenlose Stockfotos (Pexels/Pixabay), wenn Higgsfield leer ist |
| `npm run new-site -- --name "X" --city Recife` | Einen Laden anlegen (Basis für den Skill unten) |
| `npm run factcheck -- --slug x` | Prüft jede Angabe der neuen Seite gegen die Website des Ladens |
| `npm run single-file -- --slug x` | Die Seite als EINE Datei fürs Handy (offline, alle Bilder drin) |
| `npm run cashflow -- report` | Ausgaben, Einnahmen, Restbudget je Markt, Preistest |
| `npm run cashflow -- spend --market DE --channel ads --eur 12.50` | Eine Ausgabe buchen |

Mit Claude Code geht alles auch per Satz: „finde 20 Cafés in Boa Viagem“, „zeig mir die Entwürfe“, „Bistrô X hat bezahlt, mach fertig“ – die Skills in `.claude/skills/` übernehmen.

**Eine Website für einen bestimmten Laden:** in Claude Code „Website für <Laden> in <Stadt>“ sagen. Der Skill `website-fuer-laden` stellt einmal 4 Fragen (Aufbau, Farbe, Hauptknopf, fehlende Infos), baut die Seite, prüft sie (Tempo, Links, Handy, Screenshots) und zeigt sie dir.

## Cashflow (Budget, Preistest, Bericht)
- **Budget:** `BUDGET_TOTAL_EUR` (Standard 300 €), geteilt nach `BUDGET_SHARE_DE`. Jeder Brief kostet `LETTER_COST_EUR`; ist das Budget eines Marktes aufgebraucht, entstehen keine neuen Briefe. Einnahmen füllen das Budget nicht automatisch auf: Das entscheidest du.
- **Preistest:** Variante A = Grundpreis, Variante B = Grundpreis × `PRICE_B_FACTOR`. B läuft erst, wenn die Stripe-Links mit `_B` in der `.env` stehen. Nach `PRICE_TEST_MIN_SAMPLES` Leads je Variante bekommt die Variante mit mehr Umsatz pro Lead 85 % der neuen Leads.
- **Bericht:** `npm run cashflow -- report`, im Dashboard unter „Geld“ und am Ende jedes `npm run daily`.
- **Deutschland:** nur Briefe (mit Bild der Vorschau und QR-Code), Anzeigen oder persönlich. Keine Kalt-E-Mail, auch nicht an Adressen aus dem Impressum (§ 7 UWG).

## Zwei Personen
- Jeder: eigene `.env`, eigene Datenbank (`data/leads.db`, nicht im Git), eigenes Postfach, eigenes Gebiet.
- Gemeinsam über Git: `data/shared/claimed.csv` (wer welchen Betrieb hat) und `data/shared/sperrliste.csv` (Abmeldungen). `npm run daily -- --git` holt und teilt beides automatisch.

## Rechtliches (Kurzfassung, keine Rechtsberatung)
- **Brasilien**: E-Mail an veröffentlichte Firmenadressen mit berechtigtem Interesse (LGPD), echte Absenderangaben, „SAIR“ sofort beachten. WhatsApp nur, wenn der Betrieb zuerst schreibt.
- **USA**: CAN-SPAM – echte Absender- + Postadresse, Abmeldung.
- **Deutschland**: keine Kalt-Mails (§ 7 UWG) → nur Brief (`brief-de.pdf` mit QR-Code).
- Vorschauen: `noindex`, nicht verlinkt, nach 30 Tagen gelöscht, eigene Texte, KI-Bilder (markiert) oder Fotos des Ladens nur mit dessen Zustimmung (sonst nur lokal zum Zeigen vor Ort).
- Google: nur offizielle Places API; nur `place_id` dauerhaft, Rest nach 30 Tagen gelöscht.
- Steuern/Gewerbe: Noah mit Steuerberater. Das System erzeugt nur Rechnungsdaten.
