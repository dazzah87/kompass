# Kompass – Familien-Dashboard

[![Check](https://github.com/dazzah87/kompass/actions/workflows/check.yml/badge.svg)](https://github.com/dazzah87/kompass/actions/workflows/check.yml) ![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-blue)

Ein digitales Familien-Wanddisplay fürs iPad, dazu dieselbe App auf euren iPhones. Alles läuft auf eurem eigenen Rechner.

- **Kalender**: Google, Outlook/Hotmail/Microsoft 365 und iCloud **lesen und schreiben** (bis zu 5 Konten pro Person, Abgleich jede Minute). Bei mehreren Konten fragt Kompass, wohin ein neuer Termin soll. Alle Termine einer Person in **ihrer Pastellfarbe**.
- **Ansichten**: Woche Mo–So (Standard), 2 Wochen, Monat; am iPhone als Tagesliste.
- **Stundenplan** pro Kind (von Hand eingetragen), eigener Punkt in der Leiste direkt unter dem Kalender; Ferien und Feiertage werden als „schulfrei“ angezeigt.
- **Feiertage & Schulferien** (auch mehrerer Bundesländer, z. B. Berlin + Brandenburg) automatisch aus [OpenHolidays](https://www.openholidaysapi.org) (Open Data), ohne Internet werden Feiertage selbst berechnet.
- **Aufgaben für Kinder**: abhaken am Wand-Display (dort ohne Löschen), Lob bei „alles erledigt“, neue Aufgaben unterwegs per iPhone.
- **Fotos** statt Symbole für jede Person (Upload im Browser, wird quadratisch zugeschnitten).
- **Eigene Termine** direkt im Dashboard – auch für Kinder ohne E-Mail, für **mehrere Personen** gleichzeitig und als **Serie** (täglich, wöchentlich, alle 2 Wochen, monatlich, jährlich; einzelne Termine auslassbar).
- Ansichten **Liste** (ideal fürs iPhone), Tag, 3 Tage, Mo–Fr, Woche, Monat. Löschen lässt sich **rückgängig** machen.
- **Aufgaben** pro Person mit Fortschrittsring, **To-Do-** und **Einkaufsliste**, **Suche** über alles.
- **Wetter, Uhr**, Designs Hell/Dunkel/Holz/Auto, Vollbild-Kiosk, Essensplaner (vorbereitet, aus).
- **Eigene Logins** für jeden, Superadmin, Wand-Display-Konto; Änderungen erscheinen sofort auf allen Geräten.
- **API** für eine spätere iOS-App oder Kurzbefehle.

## Schnellstart (macOS)

```bash
brew install node            # einmalig, Node 22 oder neuer
npm install
npm run build && npm start   # → http://localhost:8787
```

Beim ersten Start steht im Terminal ein **Einrichtungscode**. Seite öffnen, Code eingeben, Superadmin anlegen.
Dann unter Einstellungen → Erweitert → **Logins** die Konten für euch beide und das iPad anlegen.
Beim ersten Login wählt jede Person Symbol, Lieblingsfarbe und verknüpft ihre Kalender.

Dauerbetrieb, Zugriff von unterwegs (Tailscale) und iPad-Kiosk: **[docs/SETUP-macOS.md](docs/SETUP-macOS.md)**

## Dokumentation

| Datei | Inhalt |
|---|---|
| [docs/SETUP-macOS.md](docs/SETUP-macOS.md) | Installation, Autostart, Fernzugriff, iPad/iPhone einrichten, Kalender verbinden |
| [docs/SYNC.md](docs/SYNC.md) | Google/Microsoft/iCloud zum Lesen + Schreiben einrichten |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Aufbau, Datenmodell, Rollen, Sicherheit |
| [docs/API.md](docs/API.md) | REST-API für iOS-App & Kurzbefehle |
| [docs/TESTING.md](docs/TESTING.md) | Tests, Prüfskript, Debuggen |
| [docs/GUIDELINES.md](docs/GUIDELINES.md) | Code-Regeln |
| [CLAUDE.md](CLAUDE.md) | Kurzanleitung für die Arbeit mit Claude |

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklung mit Hot-Reload (http://localhost:5173) |
| `npm run check` | Typen, Lint, Tests, Build, Smoke-Test – alles muss grün sein |
| `npm test` | nur Tests |
| `npm run service:install` | als macOS-Dienst starten (Autostart) |
| `npm run service:stop` / `service:start` / `service:status` | Server anhalten, wieder starten, prüfen |
| `npm run service:remove` | Autostart ganz entfernen |
| `npm run reset-password -- admin "neues-passwort"` | ausgesperrt? (Server vorher stoppen) |

## Lizenz

[MIT](LICENSE) © dazzah87. Selbst gehostet, ohne Cloud-Zwang, ohne Tracking.
