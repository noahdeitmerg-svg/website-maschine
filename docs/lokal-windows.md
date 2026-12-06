# Lokal auf Windows

Einmalig (ca. 10 Minuten):

1. **PowerShell** öffnen und ins Dokumente-Verzeichnis wechseln:
   ```powershell
   cd $HOME\Documents
   git clone https://github.com/noahdeitmerg-svg/website-maschine
   cd website-maschine
   powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1
   ```
   Fehlt `git`, zuerst `winget install Git.Git` ausführen und PowerShell neu öffnen.
2. Die **Claude-App** öffnen, links auf **Code** gehen und als Ort **lokal** wählen. Den Ordner `Dokumente\website-maschine` auswählen.
3. Sagen: „Website für <Laden> in <Stadt>“.

Danach läuft alles auf deinem PC, also ohne Netz-Sperren und mit deinem Internet.

Aktualisieren: `git pull` und danach `npm install`.
