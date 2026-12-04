# Kompass – Familien-Dashboard

[![Check](https://github.com/dazzah87/kompass/actions/workflows/check.yml/badge.svg)](https://github.com/dazzah87/kompass/actions/workflows/check.yml) ![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-blue) ![Node 22.18+](https://img.shields.io/badge/Node-22.18%2B-green)

**Der Familienkalender für die Wand – selbst gehostet, ohne Abo, ohne Cloud-Zwang.**
Ein iPad an der Wand zeigt Termine, Stundenplan und Aufgaben der ganzen Familie; dieselbe App läuft auf euren iPhones.
Die Daten bleiben auf eurem eigenen Rechner.

![Wochenansicht am iPad](docs/img/woche.png)

| Monat | Stundenplan | iPhone |
|---|---|---|
| ![Monatsansicht](docs/img/monat.png) | ![Stundenplan](docs/img/stundenplan.png) | ![iPhone](docs/img/iphone.png) |

<sub>Screenshots mit Beispieldaten.</sub>

## Funktionen

**Kalender**
- Google, Outlook/Hotmail/Microsoft 365 und iCloud **lesen und schreiben** – Änderungen vom Handy erscheinen nach spätestens einer Minute. Alternativ „nur lesen“ per Kalender-Link.
- Bis zu 5 Konten pro Person; jede Person hat **ihre Pastellfarbe** und ein **Foto**.
- Neuer Termin: Bei mehreren Konten fragt Kompass, in welchen Kalender er soll.
- Eigene Termine auch für Kinder ohne E-Mail, für **mehrere Personen**, als **Serie** (täglich bis jährlich, einzelne Termine auslassbar, auf Wunsch **in den Schulferien pausiert** – z. B. Training).
- Ansichten **Tag**, **Woche** (Mo–So, Standard), **2 Wochen**, **Monat** (kompakt, „+N“, mehrtägige Termine als durchgehender Balken); am iPhone als Tagesliste.
- **Karte im Termin**: Termine mit Ort zeigen eine kleine Karte – direkt in der App. Google & Co. liefern nur den Ortstext; Kompass schlägt ihn einmal bei [OpenStreetMap](https://www.openstreetmap.org) nach (nur beim Öffnen, nach deren [Regeln](https://operations.osmfoundation.org/policies/nominatim/): max. 1 Anfrage/s, alles gespeichert). Abschaltbar unter Einstellungen → Kalender.
- **Feiertage & Schulferien** fürs eigene Bundesland (auch mehrere, z. B. Berlin + Brandenburg) aus [OpenHolidays](https://www.openholidaysapi.org).

**Schule & Kinder**
- **Stundenplan** pro Kind, von Hand eingetragen; Ferien und Feiertage erscheinen als „schulfrei“. Mit **„gilt ab“** für Einschulung oder das neue Schuljahr schon vorher vorbereiten.
- **Geburtstage** automatisch: Geburtsdatum bei der Person eintragen – „🎂 Name wird 6“ erscheint jedes Jahr im Kalender, das Alter steht bei der Person.
- **Erinnerungen aufs iPhone** kurz vor Terminen (Web-Push, ohne Zusatzdienst; App vom Home-Bildschirm, https).
- **Aufgaben** pro Person mit Fortschrittsring, auch täglich, wöchentlich oder monatlich wiederkehrend; Kinder haken am Wand-Display selbst ab (dort ohne Löschen), Lob bei „alles erledigt“. **Vorlagen** für Übliches mit einem Tipp; Kinder sammeln Sterne und steigen in **Stufen** auf (abschaltbar).
- **To-Do-Liste**; neue Einträge unterwegs per iPhone. **Einkaufsliste** zusammen mit dem Essensplaner (Einstellungen → Allgemein) – was schon draufsteht, kommt nicht doppelt drauf.

**Alltag**
- Uhr, Wetter, Suche über alles, Designs Hell/Dunkel/Holz/Auto, Vollbild-Kiosk.
- Eigene Logins (Superadmin, Eltern, Wand-Display); Änderungen erscheinen sofort auf allen Geräten.
- Löschen lässt sich **rückgängig** machen. REST-API für Kurzbefehle oder eine spätere iOS-App.

## So funktioniert's

```
 iPad an der Wand ─┐                       ┌─▶ Google / Microsoft / iCloud (Kalender)
 iPhones ──────────┼─ Tailscale ─▶ Mac ────┼─▶ OpenHolidays (Ferien), Open-Meteo (Wetter), OpenStreetMap (Karte)
 Kurzbefehle/API ──┘   (privat)   Kompass  └─  Daten: data/ (bleibt bei euch)
```

Kompass läuft als kleiner Server auf einem Mac (oder Linux-Rechner). iPad und iPhones öffnen ihn im Browser
und legen ihn als App auf den Home-Bildschirm. Von unterwegs geht das über [Tailscale](https://tailscale.com) –
privat, ohne Freigabe ins offene Internet.

## Schnellstart (macOS)

```bash
brew install node                                   # einmalig (Node 22.18 oder neuer, empfohlen: 26 LTS)
git clone https://github.com/dazzah87/kompass.git ~/Developer/Kompass
cd ~/Developer/Kompass
npm install && npm run build
npm run service:install                             # startet Kompass dauerhaft im Hintergrund
grep Einrichtungscode ~/Library/Logs/Kompass/server.log
```

Dann http://localhost:8787 öffnen, den **Einrichtungscode** eingeben und den Superadmin anlegen.
Weiter geht es unter Einstellungen → **Familie** (Personen, Kalender verbinden) und Einstellungen → **Logins** (Konten für alle und fürs iPad).

Ausführlich – Autostart, Zugriff von unterwegs, iPad als Kiosk: **[docs/SETUP-macOS.md](docs/SETUP-macOS.md)**.
Kalender mit Lese- und Schreibzugriff: **[docs/SYNC.md](docs/SYNC.md)**.

**Update** (holt, baut, startet neu und prüft, dass die neue Version antwortet):
```bash
cd ~/Developer/Kompass && npm run update
```

**Docker** (z. B. Linux-Server): `docker compose up -d --build` – Daten liegen in `./data`, Einstellungen in `.env`.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run update` | auf die neueste Version aktualisieren (holen, bauen, Dienst neu starten, prüfen) |
| `npm run service:install` | als macOS-Dienst starten (Autostart, Neustart nach Absturz) |
| `npm run service:status` / `service:stop` / `service:start` | prüfen, anhalten, wieder starten |
| `npm run service:remove` | Autostart ganz entfernen |
| `npm run reset-password -- admin "neues-passwort"` | ausgesperrt? (Dienst vorher anhalten) |
| `npm run dev` | Entwicklung mit Hot-Reload (http://localhost:5173) |
| `npm run check` | Typen, Lint, Tests, Build, Smoke-Test – muss grün sein |
| `npm run e2e` | Oberflächen-Tests im Browser (iPad/iPhone) |

## Dokumentation

| Datei | Inhalt |
|---|---|
| [docs/SETUP-macOS.md](docs/SETUP-macOS.md) | Installation, Autostart, Fernzugriff, iPad/iPhone, Kalender verbinden |
| [docs/SYNC.md](docs/SYNC.md) | Google/Microsoft/iCloud zum Lesen + Schreiben einrichten |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Aufbau, Datenmodell, Rollen, Sicherheit |
| [docs/API.md](docs/API.md) | REST-API für Kurzbefehle und Apps |
| [docs/TESTING.md](docs/TESTING.md) | Tests, Prüfskript, Debuggen |
| [docs/GUIDELINES.md](docs/GUIDELINES.md) | Code-Regeln |
| [docs/BACKLOG.md](docs/BACKLOG.md) | Verschobene Ideen (z. B. IServ-Anbindung) |
| [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) | Mitmachen · Sicherheitslücken melden |
| [CLAUDE.md](CLAUDE.md) | Arbeitsanweisung für Claude (KI-Assistent) |

## Technik

TypeScript überall: React-PWA (Vite) + Node-Server (Hono), Daten als JSON-Datei mit Migrationen.
Wenige Abhängigkeiten, über 200 Unit-/API-Tests und Browser-Tests in GitHub Actions.

## Lizenz

[MIT](LICENSE) © dazzah87. Ohne Tracking. Wetter von [Open-Meteo](https://open-meteo.com), Ferien von [OpenHolidays](https://www.openholidaysapi.org), Karten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright).
