# Kompass – Familien-Dashboard

[![Check](https://github.com/dazzah87/kompass/actions/workflows/check.yml/badge.svg)](https://github.com/dazzah87/kompass/actions/workflows/check.yml) ![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-blue) ![Node 22.18+](https://img.shields.io/badge/Node-22.18%2B-green)

**Der Familienkalender für die Wand – selbst gehostet, ohne Abo, ohne Cloud-Zwang.**
Ein iPad an der Wand zeigt Termine, Stundenplan und Aufgaben der ganzen Familie; dieselbe App läuft auf euren iPhones (ab iPadOS/iOS 16 – auch ältere iPads taugen als Wand-Display).
Eure Familiendaten bleiben auf eurem eigenen Rechner – was nach draußen geht und was nicht, steht unter [Datenschutz](#datenschutz-was-verlässt-das-haus).

> 🤖 **Mit KI entwickelt:** Code, Tests und Doku entstehen größtenteils mit dem KI-Assistenten Claude (Anthropic). Die App selbst nutzt keine KI und schickt nichts an KI-Dienste – mehr unter [KI-Hinweis](#ki-hinweis).

![Wochenansicht am iPad](docs/img/woche.png)

<sub>Screenshot mit Beispieldaten (Version 0.4, Dezember 2026).</sub>

## Funktionen

**Kalender**
- Google, Outlook/Hotmail/Microsoft 365 und iCloud **lesen und schreiben** – Änderungen vom Handy erscheinen nach spätestens einer Minute. Alternativ „nur lesen“ per Kalender-Link.
- Bis zu 5 Konten pro Person; jede Person hat **ihre eigene Farbe** und ein **Foto**.
- Neuer Termin: Bei mehreren Konten fragt Kompass, in welchen Kalender er soll.
- Eigene Termine auch für Kinder ohne E-Mail, für **mehrere Personen**, als **Serie** (täglich bis jährlich, einzelne Termine auslassbar, auf Wunsch **in den Schulferien pausiert** – z. B. Training).
- Ansichten **Tag**, **Woche** (Mo–So, Standard), **2 Wochen**, **Monat** (kompakt, „+N“, mehrtägige Termine als durchgehender Balken); am iPhone als Tagesliste. Termine getönt in der Personenfarbe, der laufende hervorgehoben, **Überschneidungen** mit ⚠ markiert. Das Raster zeigt die „immer sichtbaren Uhrzeiten“ (anfangs 8–18 Uhr) und wächst mit, wenn Termine früher oder später liegen. Am iPad und Rechner zeigt **Tag** heute nur **„Jetzt & gleich“**: groß, was gerade läuft (mit Restzeit), daneben, was heute noch kommt – Ganztägiges als Leiste darüber.
- **Karte im Termin** (standardmäßig aus): Termine mit Ort zeigen eine kleine Karte – direkt in der App. Google & Co. liefern nur den Ortstext; eingeschaltet schlägt Kompass ihn einmal bei [OpenStreetMap](https://www.openstreetmap.org) nach (nur beim Öffnen, nach deren [Regeln](https://operations.osmfoundation.org/policies/nominatim/): max. 1 Anfrage/s, alles gespeichert). Einschalten unter Einstellungen → Kalender.
- **Erinnerung je Termin** („1 Tag vorher“, ganztags am Vorabend …); Erinnerungen aus Google erscheinen oben als Hinweis.
- **Feiertage & Schulferien** fürs eigene Bundesland (auch mehrere, z. B. Berlin + Brandenburg) aus [OpenHolidays](https://www.openholidaysapi.org).
- **Urlaubsansicht** (einschaltbar unter Einstellungen → Allgemein): zwölf Monate auf einen Blick – gemeinsame und eigene Urlaube, Schulferien, Feiertage, Geburtstage. Dazu Tipps: **Brückentage** („1 Urlaubstag ⇒ 4 Tage frei“), Schulferien noch ohne Urlaub, verplante Urlaubstage – jeweils mit einem Tipp als Urlaub eintragen, oder direkt im Jahr ersten und letzten Tag antippen. **Urlaubstage je Elternteil**: Jahresanspruch eintragen, „noch 12 übrig“. Trägt der andere Elternteil Urlaub für dieselben Tage ein, wird daraus ein Eintrag **„Urlaub gemeinsam“** statt zwei.

**Schule & Kinder**
- **Stundenplan** pro Kind, von Hand eingetragen, auch mit **A/B-Wochen** im Wechsel; Ferien und Feiertage erscheinen als „schulfrei“. Mit **„gilt ab“** für Einschulung oder das neue Schuljahr schon vorher vorbereiten. Ein Ganztags-Termin mit Schalter **„Schulfrei“** (krank, Brückentag) setzt Stundenplan und Schultags-Aufgaben aus.
- **Geburtstage** automatisch: Geburtsdatum bei der Person eintragen – „🎂 Name wird 6“ erscheint jedes Jahr im Kalender, das Alter steht bei der Person. Großeltern & Co. lassen sich als **„Verwandte“** markieren (zählen nie als Kind).
- **Erinnerungen aufs iPhone** kurz vor Terminen und für offene Aufgaben (Web-Push, ohne Zusatzdienst; App vom Home-Bildschirm, https) – bei Kindern mit Namen („für Nutzer 3“).
- **Aufgaben** pro Person mit Fortschrittsring, auch täglich, an Schultagen (ohne Wochenende, Feiertage und Ferien), wöchentlich oder monatlich wiederkehrend; Kinder haken am Wand-Display selbst ab (dort ohne Löschen), Lob bei „alles erledigt“. **Vorlagen** für Übliches mit einem Tipp; **Routinen** (Morgen, Abend) zeigen ihre Aufgaben nur zur passenden Zeit.
- **„Mein Tag“** für Kinder am Wand-iPad, direkt aus der Leiste: Beim Abhaken fliegt ein Stern zur Sternzahl, bei „alles geschafft“ regnet es Sterne. Kinder steigen in **Stufen** auf – die **Expedition** zeigt den Weg vom Entdecker bis zum Weltentdecker und darüber hinaus (abschaltbar) – und tauschen Sterne gegen **Belohnungen**, die ihr festlegt (mit Vorschlägen, einschaltbar). Für Ältere statt Sternen ein **Wochenziel** (auf Wunsch mit Taschengeld); Gewohntes lässt sich „ohne Stern weiterführen“. Geschwister werden nie verglichen. Ein Knopf **liest die Aufgaben vor** – mit der Stimme „Eva“ vom eigenen Rechner (Piper, ohne Internet) oder auf Wunsch einer natürlicheren Microsoft-Stimme, zur Not mit der Sprachausgabe des Geräts, ein **Countdown** zeigt „noch 5-mal schlafen“ bis Urlaub, Geburtstag oder Ferien.
- **To-Do-Liste**; neue Einträge unterwegs per iPhone. **Einkaufsliste** (was schon draufsteht, kommt nicht doppelt drauf) – einschaltbar unter Einstellungen → Allgemein.
- **Wichtige Nummern** (einschaltbar): Ärzte, Schule & Kita, Notfall – mit Sprechzeiten und Adresse, eigenen Symbolen (🚓 Polizei, 🚒 Feuerwehr …), auch am Wand-iPad. Eltern tragen sie direkt dort ein und tippen zum Ändern einen Eintrag an.

**Alltag**
- Uhr, Wetter (einschaltbar), Suche über alles, Designs Hell/Dunkel/Holz/Auto (neu eingerichtet: Auto – nachts dunkel), Vollbild-Kiosk; sanfte Übergänge beim Blättern und beim Wechsel Tag/Woche/Monat.
- **Abendmodus** (warm gedimmt ab einstellbarer Uhrzeit) und **Ruhemodus** mit großer Uhr für die Nacht.
- **Ungenutztes verschwindet von selbst:** Einkauf, Essen, Stundenplan, Nummern und Urlaub blenden sich nach vier Wochen ohne Nutzung aus – Einschalten holt alles mit Daten zurück.
- **Letzter Stand bei Ausfall:** Ist der Kompass-Server nicht erreichbar oder das WLAN weg, zeigt jedes Gerät weiter den zuletzt geladenen Stand (dazu vorsorglich die nächsten zwei Monate) – mit Hinweis „Stand von …“. Ändern geht erst wieder mit Verbindung.
- Eigene Logins (Superadmin, Eltern, Wand-Display); Änderungen erscheinen sofort auf allen Geräten. **Eltern-PIN** fürs Wand-iPad: Kinder haken ab und lösen Belohnungen ein – Löschen, Ändern und Einstellungen nur nach PIN (dann 2 Minuten Eltern-Modus).
- Löschen lässt sich **rückgängig** machen. REST-API für Kurzbefehle oder eine spätere iOS-App.
- **Ausfälle sichtbar:** Klemmt ein Kalender, der Push-Dienst, die Sicherung oder fehlen Schulferien, sagt ein Hinweis am Zahnrad in Klartext, was los ist und wo man es behebt. Unter Verwaltung → **Zustand**: Server, Sicherungen und App-Version je Gerät.

## So funktioniert's

```
 iPad an der Wand ─┐                       ┌─▶ Google / Microsoft / iCloud (Kalender)
 iPhones ──────────┼─ Tailscale ─▶ Server ─┼─▶ OpenHolidays (Ferien), Open-Meteo (Wetter), OpenStreetMap (Karte)
 Kurzbefehle/API ──┘   (privat)   Kompass  └─  Daten: data/ (bleibt bei euch)
```

Kompass läuft als kleiner Server auf einem Rechner, der immer an ist – am besten einem Linux-Server (z. B. Seedbox oder VPS), alternativ einem Mac. iPad und iPhones öffnen ihn im Browser
und legen ihn als App auf den Home-Bildschirm. Von unterwegs geht das über [Tailscale](https://tailscale.com) –
privat, ohne Freigabe ins offene Internet.

## Datenschutz: Was verlässt das Haus?

**Termine, Aufgaben, Namen, Fotos, Stundenpläne und Logins liegen nur in `data/` auf eurem Rechner** – kein Kompass-Server, kein Konto, kein Tracking, keine Werbung.
Für den Ausfall merkt sich jedes angemeldete Gerät (iPad, iPhone) den zuletzt gesehenen Stand im Browser – ohne Logins, Sitzungen und Kalender-Links; beim Abmelden wird er gelöscht.
Nach draußen geht nur Folgendes, jeweils ohne Familiendaten oder nur, wenn ihr es selbst einrichtet:

| Was | An wen | Was genau | Wann / abschalten |
|---|---|---|---|
| Kalender lesen & schreiben | Google, Microsoft, Apple (iCloud) | die Termine der verbundenen Kalender | nur, wenn ihr ein Konto verbindet (Einstellungen → Kalender) |
| Kalender-Links (iCal) | der jeweilige Anbieter | Abruf des Links | nur eingetragene Links |
| Feiertage & Schulferien | [OpenHolidays](https://www.openholidaysapi.org) (vom Server) | nur das Bundesland-Kürzel, z. B. „BE“ | Einstellungen → Kalender (Feiertage/Ferien aus) |
| Wetter | [Open-Meteo](https://open-meteo.com) (direkt vom Gerät) | Koordinaten der eingestellten Stadt; der Dienst sieht dabei die Internet-Adresse des Geräts | **bei neuer Einrichtung aus**; Einstellungen → Allgemein → Karte „Wetter“ |
| Karte im Termin | [OpenStreetMap](https://www.openstreetmap.org) (vom Server) | nur der Ortstext eines Termins, keine Namen/Uhrzeiten | **standardmäßig aus**; Einstellungen → Kalender |
| Erinnerungen aufs Handy (auch „Belohnung eingelöst“) | Push-Dienst von Apple/Google/Mozilla/Microsoft | verschlüsselte Nachricht – der Dienst kann sie nicht lesen | nur eingeschaltete Geräte (Einstellungen → Konto) |
| Sicherung am zweiten Ort | euer gewählter Ordner (z. B. iCloud Drive) | ganze Datenbank, Personenfotos und der Schlüssel zu den Kalender-Zugangsdaten, **verschlüsselt** mit eurem Passwort | nur mit `BACKUP_DIR` in `.env` |
| Vorlesen mit Microsoft-Stimme | Microsoft (Vorlesedienst des Edge-Browsers, vom Server) | der vorgelesene Satz aus „Mein Tag“, also auch Vornamen und Aufgaben | **standardmäßig aus** (dann liest Eva auf eurem Rechner); Einstellungen → Kinder → Vorlesestimme |
| Update | GitHub, npm, Hugging Face | Abruf von Code und Paketen, einmalig Piper und die Stimme Eva | nur bei `npm run update` |

## Schnellstart

**Linux-Server** (Debian, z. B. Seedbox oder VPS – empfohlen, läuft rund um die Uhr): Node 26 LTS installieren, Kompass nach `/opt/kompass` holen, `.env` anlegen, dann als root:

```bash
cd /opt/kompass && npm install && npm run build
npm run service:install                             # systemd-Dienst mit Autostart
grep Einrichtungscode /var/log/kompass/server.log
```

Schritt für Schritt, mit Tailscale (https für iPad und iPhones) und Umzug vom Mac: **[docs/SETUP-Linux.md](docs/SETUP-Linux.md)**.

**Mac** (zum Ausprobieren oder als Server):

```bash
brew install node                                   # einmalig (Node 22.18 oder neuer, empfohlen: 26 LTS)
git clone https://github.com/dazzah87/kompass.git ~/Developer/Kompass
cd ~/Developer/Kompass
npm install && npm run build
npm run service:install                             # startet Kompass dauerhaft im Hintergrund
grep Einrichtungscode ~/Library/Logs/Kompass/server.log
```

Ausführlich – Autostart, Zugriff von unterwegs, iPad als Kiosk: **[docs/SETUP-macOS.md](docs/SETUP-macOS.md)**.

Dann die Adresse öffnen (Mac: http://localhost:8787), den **Einrichtungscode** eingeben und den Superadmin anlegen.
Weiter geht es unter Einstellungen → **Familie** (Personen), → **Kalender** (Kalender verbinden) und Einstellungen → Schalter **Erweitert** → **Verwaltung** (nur Verwalter: Zustand, Logins für alle und fürs iPad, API-Schlüssel, Daten & Sicherung).
Kalender mit Lese- und Schreibzugriff: **[docs/SYNC.md](docs/SYNC.md)**.

**Update** (holt, baut, startet neu und prüft, dass die neue Version antwortet):
```bash
cd /opt/kompass && npm run update              # Linux-Server, als root (Tipp: Kurzbefehl kompass-update, docs/SETUP-Linux.md)
cd ~/Developer/Kompass && npm run update     # Mac
```

**Docker** (z. B. Linux-Server): `docker compose up -d --build` – Daten liegen in `./data`, Einstellungen in `.env`.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run update` | auf die neueste Version aktualisieren (holen, bauen, Dienst neu starten, prüfen) |
| `npm run service:install` | als Dienst starten (macOS: launchd, Linux: systemd; Autostart, Neustart nach Absturz) |
| `npm run service:status` / `service:stop` / `service:start` | prüfen, anhalten, wieder starten |
| `npm run service:remove` | Autostart ganz entfernen |
| `npm run reset-password -- admin` | ausgesperrt? Fragt das neue Passwort verdeckt ab (Dienst vorher anhalten) |
| `npm run restore -- <Sicherung>` | Sicherung zurückspielen (Dienst vorher anhalten); `--probe` prüft nur |
| `npm run dev` | Entwicklung mit Hot-Reload (http://localhost:5173) |
| `npm run check` | Typen, Lint, Tests, Build, Smoke-Test – muss grün sein |
| `npm run e2e` | Oberflächen-Tests im Browser (iPad/iPhone) |

## Dokumentation

| Datei | Inhalt |
|---|---|
| [docs/SETUP-Linux.md](docs/SETUP-Linux.md) | Linux-Server (Debian): Dienst, Tailscale, Umzug vom Mac, Update, Sicherung |
| [docs/SETUP-macOS.md](docs/SETUP-macOS.md) | Installation am Mac, Autostart, Fernzugriff, iPad/iPhone, Kalender verbinden |
| [docs/SYNC.md](docs/SYNC.md) | Google/Microsoft/iCloud zum Lesen + Schreiben einrichten |
| [docs/PRODUKT.md](docs/PRODUKT.md) | Produktregeln: Leiste, Einstellungen, Kalender, Aufgaben, Wand-iPad |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Aufbau, Datenmodell, Rollen, Sicherheit |
| [docs/API.md](docs/API.md) | REST-API für Kurzbefehle und Apps |
| [docs/TESTING.md](docs/TESTING.md) | Tests, Prüfskript, Debuggen |
| [docs/GUIDELINES.md](docs/GUIDELINES.md) | Code-Regeln |
| [docs/BACKLOG.md](docs/BACKLOG.md) | Verschobene Ideen (z. B. IServ-Anbindung) |
| [CHANGELOG.md](CHANGELOG.md) | Was sich je Version geändert hat |
| [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) | Mitmachen · Sicherheitslücken melden |
| [CLAUDE.md](CLAUDE.md) | Arbeitsanweisung für Claude (KI-Assistent, mit dem Kompass entwickelt wird – siehe [KI-Hinweis](#ki-hinweis)) |

## Technik

TypeScript überall: React-PWA (Vite) + Node-Server (Hono), Daten als JSON-Datei mit Migrationen.
Wenige Abhängigkeiten (4 im Betrieb); App und Server teilen einen geprüften Vertrag (Hono RPC). Rund 1.600 Unit-/API-Tests und gut 200 Browser-Tests (iPad/iPhone, inkl. Barrierefreiheit und altem Safari) in GitHub Actions. Gebaut für Safari 16, Neueres nur mit Rückfallebene.

## KI-Hinweis

Kompass wird **größtenteils mit KI entwickelt**: Der Maintainer gibt vor, was gebaut wird, und prüft das Ergebnis;
geschrieben werden Code, Tests, Doku und Commit-Texte überwiegend von **Claude** (KI-Assistent von Anthropic, über Claude Code).
Die Arbeitsanweisung dafür steht offen in [CLAUDE.md](CLAUDE.md). Commits und Pull Requests aus diesen Sitzungen laufen
unter dem Konto des Maintainers; einige tragen zusätzlich „Claude“ als Committer oder einen Hinweis im Text.

- **Wie geprüft wird:** Jede Änderung muss `npm run check` (Typen, Lint ohne Warnungen, Unit-/API-Tests mit Mindestabdeckung, Build, Smoke-Test)
  und die Browser-Tests in GitHub Actions bestehen; dazu Sicherheits-Reviews und -Scans des Servers. Das senkt das Risiko, ersetzt aber keine
  vollständige menschliche Prüfung jeder Zeile – Fehler sind möglich. Fundstellen bitte wie in [SECURITY.md](SECURITY.md) melden.
- **Keine KI im Betrieb:** Die laufende App enthält keine KI-Funktionen und schickt keine Familiendaten an KI-Dienste – Ausnahme nur auf Wunsch: Wer eine Microsoft-Vorlesestimme wählt, schickt die vorgelesenen Sätze an Microsofts Sprachausgabe (siehe [Datenschutz](#datenschutz-was-verlässt-das-haus)). Die Stimme „Eva“ läuft auf dem eigenen Rechner.
- **Bilder:** Die Screenshots zeigen erfundene Beispieldaten, keine echte Familie.

## Lizenz

[MIT](LICENSE) © dazzah87. Ohne Tracking. Wetter von [Open-Meteo](https://open-meteo.com), Ferien von [OpenHolidays](https://www.openholidaysapi.org), Karten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright). Schrift [Nunito](https://github.com/googlefonts/nunito) unter der SIL Open Font License (`src/styles/fonts/OFL-Nunito.txt`), liegt der App bei.
