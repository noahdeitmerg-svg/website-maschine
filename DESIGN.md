# DESIGN.md – Direction-Karten

Es gilt der Skill `signature-design` (siehe CLAUDE.md). Rangordnung: Ausdrückliche Ansage von Noah > diese Datei > Skill > andere Design-Skills.
Status (2026-12-07): Noah hat „nicht auf mich warten“ gesagt, die Vorschläge unten sind umgesetzt. Vorlagen: keine Versal-Labels, keine Ankündigungszeilen, keine 01/02/03 außer bei echten Schritten, keine Pfeile, kein eingefärbtes Wort in Überschriften, keine Schmuckkreise, keine Einblend-Animation pro Abschnitt. Offen: Die Kategorie-Presets (Farben/Schriften) in `templates/src/lib/themes.ts` sind nur noch Rückfall; jede neue Seite bekommt eigene `design`-Werte.

## A. System (die Maschine selbst, Vorlagen in `templates/`)
```
Produkt:   Fertige Vorschau-Websites für lokale Läden (Café, Restaurant, Salon, Werkstatt …) in DE und BR, aus einem brief.json.
Modus:     Überzeugen (Vorschau) – der Laden soll sich in zehn Sekunden wiedererkennen.
Charakter: persönlich, handfest, ortsgebunden.
Welt:      das, was der Laden selbst zeigt: seine Packungen, Schilder, Räume, Handwerk. Die Welt kommt aus dem Laden, nicht aus der Kategorie.
Signatur:  Jede Seite übernimmt ein wiederkehrendes Detail aus dem echten Material des Ladens (Farbe der Packung, Schildschrift, Muster).
Moment:    Hero mit dem echten Foto des Ladens; sonst ruhig.
Farbe:     pro Laden aus dem eigenen Material abgeleitet (Akzent aus Logo/Packung), Neutral zur Welt getönt. Kein Kategorie-Preset.
Schrift:   pro Laden begründet gewählt. Die bisherigen Paare (Fraunces/Inter, DM Serif/DM Sans, Playfair, Space Grotesk) sind Standardfälle, siehe Konflikte.
Layout:    4 Grundgerüste (editorial/arch/split/bold) bleiben als Baukasten, Abschnittsreihenfolge richtet sich nach der Aufgabe des Besuchers.
```

## B. Kaffeeschreinerei (Testseite, Vorschlag)
```
Produkt:   Rösterei mit Verkauf in Haigerseelbach und Store in Gießen; Bohnen, Kurse, Equipment.
Modus:     Überzeugen / Erleben (Produkt-Packungen sind das Material).
Charakter: handwerklich, hell, herzlich.
Welt:      Werkstatt und Scheune: helles Birkenholz (Bohnen-Skulptur an der Wand), Fass als Cupping-Tisch, Risografie-Packungen in Pink, Orange, Gelb, Blau.
Signatur:  Die Packungen als Farbflächen: jeder Abschnitt nimmt die Farbe einer Packung als Hintergrund.
Moment:    Hero: Inhaber-Foto groß (nur mit Zustimmung). Zweiter Moment: Sortiment als Reihe der Packungen, jede in ihrer Hintergrundfarbe.
Farbe:     Birkenholz-Creme (getönt, kein #fff), Tiefbraun für Text, Packungs-Pink, Packungs-Orange, Packungs-Gelb. Akzent selten.
Schrift:   Besley (Clarendon-Art wie Holzlettern und die Slab-Schrift auf ihren Packungen) fett für Überschriften, Hanken Grotesk für Text.
Umsetzung: layout shelf, Akzent #a83869 (Packungs-Magenta), Grund #f2ead8 (Birke), Tief #3a2018 (Röstbraun).
Layout:    Sortiment zuerst (Bohnen kaufen ist die Handlung), dann Rösterei/Orte, dann Kurse.
```

## Ausnahmen mit Grund
- Vorschau-Banner und Hinweis „Vorschau“: Pflicht aus CLAUDE.md Regel 4, bleibt.
- Beispielfotos werden pro Bild gekennzeichnet (Regel 4).
