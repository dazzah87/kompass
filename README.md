# Kompass – Familien-Dashboard

[![Check](https://github.com/dazzah87/kompass/actions/workflows/check.yml/badge.svg)](https://github.com/dazzah87/kompass/actions/workflows/check.yml) ![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-blue) ![Node 22.18+](https://img.shields.io/badge/Node-22.18%2B-green)

**Der Familienkalender für die Wand – selbst gehostet, ohne Abo, ohne Cloud-Zwang.**
Ein iPad an der Wand zeigt Termine, Stundenplan und Aufgaben der ganzen Familie, dieselbe App läuft auf euren iPhones. Es reicht iPadOS/iOS 16.4, auch ältere iPads taugen also als Wand-Display.
Eure Familiendaten bleiben auf eurem eigenen Rechner. Was nach draußen geht und was nicht, steht unter [Datenschutz](#datenschutz-was-verlässt-das-haus).

[Funktionen](#funktionen) · [So funktioniert's](#so-funktionierts) · [Datenschutz](#datenschutz-was-verlässt-das-haus) · [Schnellstart](#schnellstart) · [Dokumentation](#dokumentation) · [KI-Hinweis](#ki-hinweis)

> 🧪 **Vor der Beta:** Kompass läuft täglich in einer Familie, ist aber noch ein Experimentierfeld. Funktionen und Aussehen können sich jederzeit ändern. Was zuletzt neu war, steht im [CHANGELOG](CHANGELOG.md).

> 🤖 **Mit KI entwickelt:** Code, Tests und Doku entstehen größtenteils mit dem KI-Assistenten Claude (Anthropic). Die App schickt nichts an KI-Dienste; nur „Kurz gemeldet“ im Bereich Musik nutzt eine Spracherkennung und ein kleines Sprachmodell, beide laufen auf eurem eigenen Server – mehr unter [KI-Hinweis](#ki-hinweis).

![Startseite am iPad: links Uhr, Wetter und Bereiche, rechts die Termine von heute und morgen](docs/img/start.png)

<p>
  <img src="docs/img/woche.png" alt="Wochenansicht am iPad mit Terminen in den Farben der Personen" width="73%">
  <img src="docs/img/start-iphone.png" alt="Startseite am iPhone mit den Terminen von heute und offenen Aufgaben" width="24%">
</p>

<sub>Startseite und Woche am iPad, Startseite am iPhone. Alle Termine und Personen sind erfunden.</sub>

## Funktionen

Jeden Bereich könnt ihr einzeln ein- oder ausschalten (Einstellungen → Funktionen).

### Startseite
- **iPad:** eine Tafel ohne Scrollen. Links die Startkarte mit Gruß, großer Uhr und Wetter, darunter je Bereich eine Zeile (Schule, Aufgaben, Listen, Vorfreude, Lokales, Musik). Rechts **Heute** und **Morgen**: Der laufende oder nächste Termin steht groß in der Farbe der Person da, mit „in 40 Min“ oder „läuft“.
- **iPhone:** dieselben Bereiche als Kacheln in eurer Reihenfolge. Was gerade leer ist, schrumpft auf eine Zeile.

### Kalender
- **Lesen und schreiben** mit Google, Outlook/Hotmail/Microsoft 365, iCloud und anderen CalDAV-Kalendern. Änderungen vom Handy sind nach spätestens einer Minute da. Kalender-Links (iCal) gehen auch, dann nur zum Lesen. Bis zu 5 Konten pro Person.
- Ansichten **Tag**, **Woche**, **2 Wochen** und **Monat**, am iPhone eine Tagesliste. Jede Person hat ihre Farbe, gemeinsame Termine zeigen die Farben aller Beteiligten, Überschneidungen sind markiert.
- **Eigene Termine**, auch für Kinder ohne E-Mail, für mehrere Personen und als Serie, auf Wunsch mit Pause in den Schulferien. Beim Tippen schlägt Kompass frühere Termine samt Dauer und Ort vor.
- **Wer fährt, wer holt ab?** Bei Terminen mit Kind auf Wunsch eintragen, wer bringt und wer abholt.
- **Dienstreisen** erkennt Kompass am Titel („Dienstreise“, „Tagung“, „Nutzer 1 in Rom“). Am Vorabend bekommt einen Hinweis, wer zu Hause bleibt.
- **Feiertage und Schulferien** für ein oder mehrere Bundesländer, **Geburtstage** mit Alter, auf Wunsch eine kleine **Karte** im Termin.

### Schule, Aufgaben und „Mein Tag“
- **Stundenplan** pro Kind, auch mit A/B-Wochen und vorbereitet mit „gilt ab“. An Feiertagen, in den Ferien und an Tagen mit „Schulfrei“ ist frei.
- **Aufgaben** pro Person, einmalig oder wiederkehrend, auch „an Schultagen“. **Routinen** wie Morgen und Abend erscheinen nur zu ihrer Uhrzeit.
- **„Mein Tag“** für Kinder am Wand-iPad: große Karten zum Abhaken, Vorlesen mit einer Stimme vom eigenen Server, Sterne, Stufen und Belohnungen, die ihr festlegt. Für Ältere wird daraus eine Liste mit Wochenziel. Geschwister werden nie verglichen. Ein Countdown zeigt „noch 5-mal schlafen“.
- **Listen:** To-Dos und Einkaufsliste, auf Wunsch in beide Richtungen mit **Cookidoo** (Thermomix) abgeglichen.

### Vorfreude und Lokales
- **Vorfreude** zeigt das ganze Jahr mit Urlaub, Ferien, Feiertagen, Geburtstagen und Dienstreisen. „Planen“ findet Lücken in der Ferien- und Kita-Betreuung, schlägt Brückentage vor und zählt die Urlaubstage je Person samt Resturlaub.
- **Lokales** sammelt Ärzte, Schule und Kita, Ämter und Notrufe mit Sprechzeiten und Adresse. „Jetzt offen“ zeigt, wer gerade erreichbar ist.

### Musik
- Ein Player für **Radio** (rbb24 Inforadio, radioeins, JAM FM, 94,3 rs2) und die Musik vom eigenen **Plex**-Server, in Safari per **AirPlay** auf Boxen. „Läuft gerade“ nennt Interpret und Titel.
- **„Kurz gemeldet“** beim Inforadio: Der Kompass-Server hört mit und zeigt zum laufenden Thema die passende Meldung von tagesschau oder rbb24 ([so geht das](docs/HOME.md)).

### Im Alltag
- **Eltern-PIN** fürs Wand-iPad: Kinder haken ab und lösen Belohnungen ein. Löschen, Ändern und Einstellungen gehen nur mit PIN.
- **Erinnerungen aufs Handy** vor Terminen, für offene Aufgaben und als Wochenvorschau, ohne Zusatzdienst.
- **Hell, Dunkel oder Auto**, abends warm gedimmt, nachts eine große Uhr, auf Wunsch mit euren **Familienfotos**.
- **Letzter Stand bei Ausfall:** Sind Server oder WLAN weg, zeigt jedes Gerät weiter, was es zuletzt geladen hat.
- **Störungen in Klartext:** Klemmt ein Kalender, die Sicherung oder ein Update, steht am Zahnrad, was los ist und wo man es behebt.
- **Rückgängig** statt Rückfragen beim Löschen. Was vier Wochen niemand nutzt, blendet sich selbst aus, die Daten bleiben.
- **REST-API** für Kurzbefehle ([docs/API.md](docs/API.md)).

## So funktioniert's

```
 iPad an der Wand ─┐                       ┌─▶ Google / Microsoft / iCloud (Kalender)
 iPhones ──────────┼─ Tailscale ─▶ Server ─┼─▶ OpenHolidays (Ferien), Open-Meteo (Wetter), OpenStreetMap (Karte)
 Kurzbefehle/API ──┘   (privat)   Kompass  ├─▶ Radiosender, tagesschau/rbb24, Plex, Cookidoo (nur wenn eingeschaltet)
                                           └─  Daten: data/ (bleibt bei euch)
```

Kompass läuft als kleiner Server auf einem Rechner, der immer an ist – am besten einem Linux-Server (z. B. Seedbox oder VPS), alternativ einem Mac. iPad und iPhones öffnen ihn im Browser
und legen ihn als App auf den Home-Bildschirm. Von unterwegs geht das über [Tailscale](https://tailscale.com) –
privat, ohne Freigabe ins offene Internet.

## Datenschutz: Was verlässt das Haus?

**Termine, Aufgaben, Namen, Fotos, Stundenpläne und Logins liegen nur in `data/` auf eurem Rechner** – kein Kompass-Server, kein Konto, kein Tracking, keine Werbung.
Zugangsdaten der Kalender-Konten, Kalender-Links und die Zugänge zu Plex und Cookidoo liegen dort **verschlüsselt**; der Schlüssel liegt daneben im Datenordner und gehört mit zur Sicherung.
Für den Ausfall merkt sich jedes angemeldete Gerät (iPad, iPhone) den zuletzt gesehenen Stand im Browser – ohne Logins, Sitzungen und Kalender-Links; beim Abmelden wird er gelöscht.
Nach draußen geht nur Folgendes, jeweils ohne Familiendaten oder nur, wenn ihr es selbst einrichtet:

| Was | An wen | Was genau | Wann / abschalten |
|---|---|---|---|
| Kalender lesen & schreiben | Google, Microsoft, Apple (iCloud) | die Termine der verbundenen Kalender | nur, wenn ihr ein Konto verbindet (Einstellungen → Kalender) |
| Kalender-Links (iCal) | der jeweilige Anbieter | Abruf des Links | nur eingetragene Links |
| Feiertage & Schulferien | [OpenHolidays](https://www.openholidaysapi.org) (vom Server) | nur das Bundesland-Kürzel, z. B. „BE“ | Einstellungen → Kalender (Feiertage/Ferien aus) |
| Wetter | [Open-Meteo](https://open-meteo.com) (direkt vom Gerät) | Koordinaten der eingestellten Stadt; der Dienst sieht dabei die Internet-Adresse des Geräts | **bei neuer Einrichtung aus**; Einstellungen → Funktionen → Karte „Wetter“ |
| Karte im Termin | [OpenStreetMap](https://www.openstreetmap.org) (vom Server) | nur der Ortstext eines Termins, keine Namen/Uhrzeiten | **standardmäßig aus**; Einstellungen → Kalender |
| Erinnerungen aufs Handy (auch „Belohnung eingelöst“) | Push-Dienst von Apple/Google/Mozilla/Microsoft | verschlüsselte Nachricht – der Dienst kann sie nicht lesen | nur eingeschaltete Geräte (Einstellungen → Konto) |
| Sicherung am zweiten Ort | euer gewählter Ordner (z. B. iCloud Drive) | ganze Datenbank, Fotos und der Schlüssel zu den Zugangsdaten und Kalender-Links, **verschlüsselt** mit eurem Passwort | nur mit `BACKUP_DIR` in `.env` |
| Radio | die Sender (Streams direkt vom Gerät; Logos und „Läuft gerade“ vom Server, von Stream und Webseite des Senders) | nur Abruf; der Sender sieht die Internet-Adresse des Geräts bzw. Servers | Streams und „Läuft gerade“ nur, solange ein Sender läuft, Logos höchstens alle 30 Tage; Bereich „Musik“ **anfangs aus** (Einstellungen → Funktionen) |
| „Kurz gemeldet“ | [tagesschau](https://www.tagesschau.de) und [rbb24](https://www.rbb24.de) (vom Server) | Abruf der Meldungslisten; Suche bei tagesschau mit zwei im Radio gehörten Stichwörtern – keine Familiendaten. Spracherkennung und Zuordnung laufen nur auf eurem Server | nur, solange jemand Inforadio mit offenem Reiter „Radio“ hört |
| Plex | euer eigener Plex-Server (vom Server) | Abruf eurer Musik, Listen und Cover | nur, wenn Eltern Plex verbinden (Einstellungen → Funktionen → Plex) |
| Einkaufsliste ⇄ Cookidoo | Vorwerk (Cookidoo, vom Server) | die Einträge der Einkaufsliste; das Passwort nur einmal beim Verbinden (nicht gespeichert) | nur, wenn Eltern Cookidoo verbinden (Einstellungen → Funktionen → Cookidoo) |
| Update | GitHub, npm, PyPI, Hugging Face | Abruf von Code und Paketen, einmalig Piper und die Stimme Eva, die Spracherkennung (faster-whisper) und das Sinn-Modell für „Kurz gemeldet“ | nur beim Update (von Hand oder mit `AUTO_UPDATE=1` jede Nacht) |

## Schnellstart

**Linux-Server** (Debian, z. B. Seedbox oder VPS – empfohlen, läuft rund um die Uhr): Node 26 LTS installieren, Kompass nach `/opt/kompass` holen, `.env` anlegen, dann als root:

```bash
cd /opt/kompass && bash scripts/build.sh            # als Nutzer „kompass-bau“ ohne Rechte
bash scripts/service.sh                             # systemd-Dienst mit Autostart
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
cd /opt/kompass && bash scripts/update.sh      # Linux-Server, als root (Tipp: Kurzbefehl kompass-update, docs/SETUP-Linux.md)
cd ~/Developer/Kompass && npm run update     # Mac
```
Auf dem Linux-Server geht das auch jede Nacht von selbst (`AUTO_UPDATE=1` in `.env`, siehe [docs/SETUP-Linux.md](docs/SETUP-Linux.md#aktualisieren)). Läuft die neue Version nicht, geht Kompass automatisch zur vorherigen zurück.

## Befehle

Auf dem Linux-Server als root nie `npm run …`, sondern die direkten Befehle aus [docs/SETUP-Linux.md](docs/SETUP-Linux.md).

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
| [docs/PRODUKT.md](docs/PRODUKT.md) | Produktregeln: Übersicht, je Bereich in `docs/produkt/` |
| [DESIGN.md](DESIGN.md) | Erscheinungsbild: Grundsätze, wie neue Optik entsteht |
| [docs/ENTSCHEIDUNGEN.md](docs/ENTSCHEIDUNGEN.md) | Warum Kompass so gebaut ist: Entscheidungen mit Grund und Folge |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Aufbau, Datenmodell, Rollen, Sicherheit |
| [docs/HOME.md](docs/HOME.md) | Bereich „Musik“: Radio, Plex, AirPlay, „Kurz gemeldet“ |
| [docs/API.md](docs/API.md) | REST-API für Kurzbefehle und Apps |
| [docs/TESTING.md](docs/TESTING.md) | Tests, Prüfskript, Debuggen |
| [docs/GUIDELINES.md](docs/GUIDELINES.md) | Code-Regeln |
| [docs/BACKLOG.md](docs/BACKLOG.md) | Verschobene Ideen (z. B. IServ-Anbindung) |
| [CHANGELOG.md](CHANGELOG.md) | Was sich je Version geändert hat |
| [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) | Mitmachen · Sicherheitslücken melden |
| [CLAUDE.md](CLAUDE.md) | Arbeitsanweisung für Claude (KI-Assistent, mit dem Kompass entwickelt wird – siehe [KI-Hinweis](#ki-hinweis)) |

## Technik

TypeScript überall: React-PWA (Vite) + Node-Server (Hono), Daten als JSON-Datei mit Migrationen; dazu auf dem Server Python für Vorlesestimme (Piper), Spracherkennung und Sinn-Abgleich.
Wenige Abhängigkeiten (4 im Betrieb); App und Server teilen einen geprüften Vertrag (Hono RPC). Unit-, API- und Browser-Tests (iPad/iPhone, inkl. Barrierefreiheit, Safaris Technik und fehlenden Funktionen von Safari 16) laufen bei jeder Änderung in GitHub Actions. Gebaut für Safari 16, Neueres nur mit Rückfallebene.

## KI-Hinweis

Kompass wird **größtenteils mit KI entwickelt**: Der Maintainer gibt vor, was gebaut wird, und prüft das Ergebnis;
geschrieben werden Code, Tests, Doku und Commit-Texte überwiegend von **Claude** (KI-Assistent von Anthropic, über Claude Code).
Die Arbeitsanweisung dafür steht offen in [CLAUDE.md](CLAUDE.md). Commits und Pull Requests aus diesen Sitzungen laufen
unter dem Konto des Maintainers; einige tragen zusätzlich „Claude“ als Committer oder einen Hinweis im Text.

- **Wie geprüft wird:** Jede Änderung muss `npm run check` (Typen, Lint ohne Warnungen, Unit-/API-Tests mit Mindestabdeckung, Build, Smoke-Test)
  und die Browser-Tests in GitHub Actions bestehen; dazu Sicherheits-Reviews und -Scans des Servers. Das senkt das Risiko, ersetzt aber keine
  vollständige menschliche Prüfung jeder Zeile – Fehler sind möglich. Fundstellen bitte wie in [SECURITY.md](SECURITY.md) melden.
- **Keine KI-Dienste im Betrieb:** Die laufende App schickt keine Familiendaten an KI-Dienste. Was sie an Sprachtechnik nutzt, läuft auf dem eigenen Rechner: die Vorlesestimme „Eva“ und – nur für „Kurz gemeldet“ im Bereich Musik – eine Spracherkennung (faster-whisper) und ein kleines Sprachmodell (multilingual-e5-small), die das Gehörte der passenden Meldung zuordnen (siehe [Datenschutz](#datenschutz-was-verlässt-das-haus)).
- **Bilder:** Die Screenshots zeigen erfundene Beispieldaten, keine echte Familie.

## Lizenz

[MIT](LICENSE) © dazzah87. Ohne Tracking. Wetter von [Open-Meteo](https://open-meteo.com), Ferien von [OpenHolidays](https://www.openholidaysapi.org), Karten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright). Schrift [Nunito](https://github.com/googlefonts/nunito) unter der SIL Open Font License (`src/styles/fonts/OFL-Nunito.txt`), liegt der App bei.
