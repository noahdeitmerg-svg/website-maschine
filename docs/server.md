# Server: 24/7 betreiben

Was dann läuft:
- **Dashboard** rund um die Uhr unter `https://<deine-domain>` (mit Login). Von überall erreichbar, auch vom Handy.
- **Tageslauf** Mo–Fr um `DAILY_AT` mit Leads, Analyse, Vorschauen, Entwürfen und Follow-ups.
- **Alle 30 Minuten:**
  - Postfach lesen
  - Zahlungen abholen
  - freigegebene Mails senden

Gesendet wird nur, was ihr im Dashboard freigegeben habt (Phase 1).

## Einmalig einrichten (ca. 20 Minuten)

1. **Server mieten.** Ein kleiner Linux-Server mit 2 GB RAM reicht, z. B. Hetzner CX22 für ca. 4–5 €/Monat. Wähle Ubuntu 24.04 und lege beim Bestellen deinen SSH-Schlüssel an.
2. **Domain für das Dashboard.** Lege beim Domain-Anbieter einen **A-Record** an, z. B. `dashboard.deinedomain.com` → IP des Servers.
3. **Auf dem Server** (per `ssh root@<IP>`):
   ```bash
   curl -fsSL https://get.docker.com | sh
   ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519 && cat ~/.ssh/id_ed25519.pub
   ```
   Den ausgegebenen Schlüssel trägst du in GitHub ein: Repo → Settings → Deploy keys → Add, Haken bei **Allow write access**.
   ```bash
   ssh-keyscan github.com >> ~/.ssh/known_hosts
   git clone git@github.com:<owner>/website-maschine.git && cd website-maschine
   cp .env.example .env && nano .env
   ```
   In `.env` trägst du alle Werte selbst ein, wie am eigenen Rechner. Dazu kommen:
   - `DASHBOARD_DOMAIN`
   - `DASHBOARD_PASSWORD` (mindestens 12 Zeichen)
   - `DAILY_AT`
4. **Starten:**
   ```bash
   docker compose up -d --build
   ```
   Danach `https://<DASHBOARD_DOMAIN>` öffnen und mit Benutzer `team` (oder `DASHBOARD_USER`) und deinem Passwort anmelden. HTTPS richtet sich automatisch ein.

## Alltag

| Was | Befehl auf dem Server (im Ordner `website-maschine`) |
|---|---|
| Läuft es? | `docker compose ps` |
| Was ist passiert? | `tail -50 data/runs/server.log` |
| Neue Version holen | `git pull && docker compose up -d --build` |
| Anhalten | `docker compose down` |

## Zwei Personen
Jeder betreibt seinen eigenen Server oder seine eigene Kopie, mit eigener `.env` (`OWNER`, Absender) und eigenem Gebiet. Die Listen „wer hat welchen Laden“ und die Sperrliste teilt der Tageslauf automatisch über GitHub. Deshalb braucht jeder Server einen Deploy-Key mit Schreibrecht.

## Websites für einen bestimmten Laden
Dafür braucht ihr keinen Server. Öffne Claude Code (auch im Browser unter claude.ai/code mit diesem GitHub-Repo) und sag: „Website für <Laden> in <Stadt>“. Der Skill `website-fuer-laden` stellt einmal seine Fragen und liefert die geprüfte Seite.

## Sicherheit
- Das Dashboard startet ohne `DASHBOARD_PASSWORD` gar nicht, wenn es von außen erreichbar ist.
- `.env` bleibt nur auf dem Server, nie in Git.
- Datenbank (`data/leads.db`) regelmäßig sichern, z. B. mit `cp data/leads.db ~/backup-$(date +%F).db` oder einem Hetzner-Backup (+20 %).
