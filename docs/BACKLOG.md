# Backlog

Bewusst verschobene Ideen – mit dem Grund, warum sie warten. Neues oben einsortieren, Erledigtes löschen.

## Wartet auf andere

### IServ-Anbindung (Stundenplan)
- **Ziel:** Stundenplan des Kindes automatisch aus IServ statt von Hand.
- **Warum warten:** IServ bietet derzeit keine offizielle Schnittstelle bzw. keinen Kalender-Export für den Stundenplan (Stand 12/2026, IServ-Hilfe zum Modul „Stundenplan“). Inoffizielles Auslesen mit Eltern-Passwort ist unsicher und bricht bei Updates – nicht gewollt.
- **Weiter, sobald:** IServ oder die Schule einen ICS-Abo-Link / eine API für Eltern anbietet. Dann: Import in `shared/timetable.ts` (Zuordnung Stunde ↔ Uhrzeit) + Abgleich wie bei Feiertagen.
- **Schon heute möglich (ohne Code):** IServ-*Kalender* (Termine, Klausuren, Aufgaben) per CalDAV oder ICS-Link unter Einstellungen → Familie → Kalender verbinden → „Anderer (CalDAV)“. Mit IServ nicht getestet.
- **Kleine Vorstufen (optional):** „IServ“ als eigene Auswahl im Verbinden-Dialog mit Anleitung; Knopf „Vertretungsplan“ im Stundenplan, der den öffentlichen Plan-Link der Schule öffnet.

### Build-Werkzeuge: 4 „moderate“ npm-audit-Meldungen
- `vite-plugin-pwa` → `workbox-build` → `glob`/`minimatch`; nur beim Bauen, nicht in der App.
- **Weiter, sobald:** Dependabot eine verträgliche Version vorschlägt. Kein `npm audit fix --force`.

### TypeScript 7
- Dependabot-Vorschlag (PR #4) scheiterte: `typescript-eslint` 8.74 unterstützt nur TypeScript < 6.1.
- In `.github/dependabot.yml` sind TypeScript-Hauptversionen deshalb ausgeschlossen.
- **Weiter, sobald:** `npm view typescript-eslint peerDependencies` TypeScript 7 erlaubt. Dann Ausschluss entfernen, `typescript` auf `~7.0` heben, `npm run check`.

## Später

### Umzug auf einen gemieteten Server (VPS oder Seedbox)
- Bevorzugt kleiner VPS in Deutschland (Debian, monatlich kündbar); Seedbox nur mit root und wenn der Anbieter Dauerprogramme erlaubt.
- Umfang: Linux-Anleitung (analog zu SETUP-macOS), Installationsskript (Node 22, Dienst, Tailscale), nächtliche Sicherung von `data/`. Docker-Variante existiert (`docker-compose.yml`).
- **Erst beim Umzug wichtig:** `docker-compose.yml` nutzt `env_file` mit `required: false` – das braucht Docker Compose 2.24 oder neuer (`docker compose version`). Ältere Versionen brechen beim Start ab; dann Docker aktualisieren. Auf dem Mac ohne Docker egal.

### Essensplaner
- Code vorhanden, standardmäßig aus (Einstellungen → Allgemein). Bei Bedarf weiterentwickeln.

### App-Icon als PNG neu erzeugen
- `public/icon.svg` zeigt die Kompassrose; `icon-192.png`, `icon-512.png` und `apple-touch-icon.png` sind noch die alten Bilder.
