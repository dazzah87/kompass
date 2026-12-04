# Backlog

Bewusst verschobene Ideen – mit dem Grund, warum sie warten. Neues oben einsortieren, Erledigtes löschen.

## Wartet auf andere

### IServ-Anbindung (Stundenplan)
- **Ziel:** Stundenplan des Kindes automatisch aus IServ statt von Hand.
- **Warum warten:** IServ bietet derzeit keine offizielle Schnittstelle bzw. keinen Kalender-Export für den Stundenplan (Stand 12/2026, IServ-Hilfe zum Modul „Stundenplan“). Inoffizielles Auslesen mit Eltern-Passwort ist unsicher und bricht bei Updates – nicht gewollt.
- **Weiter, sobald:** IServ oder die Schule einen ICS-Abo-Link / eine API für Eltern anbietet. Dann: Import in `shared/timetable.ts` (Zuordnung Stunde ↔ Uhrzeit) + Abgleich wie bei Feiertagen.
- **Schon heute möglich (ohne Code):** IServ-*Kalender* (Termine, Klausuren, Aufgaben) per CalDAV oder ICS-Link unter Einstellungen → Familie → Kalender verbinden → „Anderer (CalDAV)“. Mit IServ nicht getestet.
- **Kleine Vorstufen (optional):** „IServ“ als eigene Auswahl im Verbinden-Dialog mit Anleitung; Knopf „Vertretungsplan“ im Stundenplan, der den öffentlichen Plan-Link der Schule öffnet.

### Build-Werkzeuge: erzwungene glob-Version wieder entfernen
- `workbox-build` (über `vite-plugin-pwa`) verlangt `glob` 11 mit bekannten Lücken (GHSA-3g3m-2fjr-6pw4, minimatch GHSA-g3hv-75wg-m249 / GHSA-c859-jr93-m5j4). Nur beim Bauen, nicht in der App.
- Übergangslösung: `overrides` in `package.json` erzwingt `glob` ^14.0.7 (workbox nutzt nur `globSync`; Offline-Dateien beim Bauen geprüft: unverändert). `npm audit`: 0 Lücken.
- **Weiter, sobald:** `npm view workbox-build@latest dependencies.glob` ≥ 14 verlangt. Dann `overrides` entfernen, `npm install`, `npm audit`, `npm run check`.

### TypeScript 7
- Dependabot-Vorschlag (PR #4) scheiterte: `typescript-eslint` 8.74 unterstützt nur TypeScript < 6.1.
- In `.github/dependabot.yml` sind TypeScript-Hauptversionen deshalb ausgeschlossen.
- **Weiter, sobald:** `npm view typescript-eslint peerDependencies` TypeScript 7 erlaubt. Dann Ausschluss entfernen, `typescript` auf `~7.0` heben, `npm run check`.

## Später

### Aus der Jahres-Simulation (Vater/Mutter, 2026-12)
- **A/B-Wochen im Stundenplan** (im Wechsel). „Gilt ab“ für Einschulung/Schuljahr ist umgesetzt.
- **Nachtmodus fürs Wand-Display als Vorgabe**: Neue Installationen mit Design „Auto“ (dunkel 20–7 Uhr) statt „Hell“ starten. Bestehende: Einstellungen → Anzeige → Auto.

### Ideen aus der UX-Runde (2026-12)
- **„Jetzt & Gleich“-Leiste** über dem Kalender: laufender und nächster Termin mit „in 25 Min.“ – fürs Vorbeigehen am Wand-Display.
- **Termin in einem Satz**: „Zahnarzt Nutzer 3 Di 15:30“ ⇒ Titel, Person, Tag, Uhrzeit vorausgefüllt (reine Erkennung in `shared/`, gut testbar). Passt zum neuen Formular mit „Mehr“.
- **Vorlagen für Wiederkehrendes** („Fußball“, „Elternabend“): gespeicherte Dauer/Person/Ort, Vorschläge aus bisherigen Einträgen.
- **Eine Datenschicht für alle Ansichten**: Kalender, Aufgaben, Erinnerungen, Wochenvorschau und Konflikte holen Termine über einen gemeinsamen Weg (heute leicht unterschiedlich) – erleichtert „Jetzt & Gleich“.

### Umzug auf einen gemieteten Server (VPS oder Seedbox)
- Bevorzugt kleiner VPS in Deutschland (Debian, monatlich kündbar); Seedbox nur mit root und wenn der Anbieter Dauerprogramme erlaubt.
- Umfang: Linux-Anleitung (analog zu SETUP-macOS), Installationsskript (Node 26 LTS, Dienst, Tailscale), nächtliche Sicherung von `data/`. Docker-Variante existiert (`docker-compose.yml`).
- **Erst beim Umzug wichtig:** `docker-compose.yml` nutzt `env_file` mit `required: false` – das braucht Docker Compose 2.24 oder neuer (`docker compose version`). Ältere Versionen brechen beim Start ab; dann Docker aktualisieren. Auf dem Mac ohne Docker egal.

### Essensplaner
- Code vorhanden, standardmäßig aus (Einstellungen → Allgemein). Bei Bedarf weiterentwickeln.

### App-Icon als PNG neu erzeugen
- `public/icon.svg` zeigt die Kompassrose; `icon-192.png`, `icon-512.png` und `apple-touch-icon.png` sind noch die alten Bilder.
