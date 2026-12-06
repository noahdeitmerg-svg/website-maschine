# DNS – live schalten ohne Kundenpasswort

Wir hosten die Website (Cloudflare Pages). Der Kunde ändert **nur** etwas bei seinem Domain-Anbieter. Wir fragen nie nach Passwörtern.

Zwei Wege – `scripts/finalize.ts` erzeugt für jeden Kunden die passende Anleitung mit seinen echten Werten (`sites/<slug>/dns-anleitung.md`):

| Weg | Kunde macht | Wann |
|---|---|---|
| **A – Nameserver (Standard)** | 2 Nameserver beim Anbieter eintragen | Immer möglich, auch für `dominio.com.br` ohne www. Bestehende E-Mail-Einträge (MX) übernimmt Cloudflare automatisch – **vorher prüfen**, ob alle übernommen wurden. |
| **B – Nur www (CNAME)** | 1 Eintrag `www` → `<projekt>.pages.dev` | Wenn der Kunde seine DNS nicht abgeben will (z. B. E-Mail beim Anbieter). Ohne www leitet dann nur der Anbieter weiter – falls er das kann. |

## Wo klicken (Stand Dez. 2026 – Screenshots je Anbieter nachreichen, wenn der erste echte Kunde durch ist)

**Registro.br** (alle `.br`): registro.br → Entrar → Domínio anklicken → „DNS“ → „Alterar servidores DNS“ → die 2 Cloudflare-Nameserver eintragen → Salvar. (Weg B: „Configurar zona DNS“ → Nova entrada → Tipo CNAME, Nome `www`, Dados `<projekt>.pages.dev`.) Registro.br hat keine Weiterleitung für die Domain ohne www → bei `.br` immer Weg A.

**Hostinger**: hPanel → Domains → Domain wählen → DNS / Nameservers → „Change nameservers“ → eigene Nameserver eintragen.

**GoDaddy**: My Products → Domain → DNS → Nameservers → Change → „I'll use my own nameservers“.

**IONOS**: Domains & SSL → Domain → Zahnrad → Nameserver → „Andere Nameserver verwenden“.

**Strato**: Domains → Domainverwaltung → Zahnrad → „Nameserver verwalten“ → „Andere Nameserver“.

Dauer: meist 1–4 Stunden, max. 48 h. `node scripts/finalize.ts --slug x --check-domain` zeigt den Stand.

## Alternative, wenn der Kunde gar nichts ändern will
- Kunde lädt uns als Mitarbeiter in sein Hosting ein (eigener Zugang für uns, kein geteiltes Passwort), oder
- wir schicken `sites/<slug>/site.zip` zum Hochladen.
