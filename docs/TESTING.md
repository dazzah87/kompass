# Tests & Debuggen

## Prüfskript

```bash
npm run check      # tsc (zweiter Lauf tsconfig.server.json: Server ohne DOM, Importe mit .ts) → Prettier für alle Code- und CSS-Dateien (`npm run format` behebt) → eslint (0 Warnungen) → vitest + Abdeckungs-Schwellen (gesamt und je Datei: mindestens 80 % der Zeilen und 60 % der Verzweigungen, ältere Ausnahmen in `scripts/coverage-floor.ts` dürfen nur steigen) → vite build → Startpaket-Größe (Grenze in scripts/check.sh; sonst über src/components/lazy.tsx nachladen) → smoke-test
```

Nur wenn alles grün ist, gilt eine Änderung als fertig.

## Unit- und API-Tests (Vitest)

Tests liegen **neben dem Code** (`*.test.ts`):

| Datei | Prüft |
|---|---|
| `shared/settings.test.ts`, `shared/palette.test.ts` | Einstellungs-Validierung, Migration alter Einstellungen, Farben |
| `server/auth.test.ts` | Passwort-Hashing, Regeln |
| `server/calendar.test.ts` | iCal: Wiederholungen, Zeitzonen, Ganztägiges, Abgesagtes, URL-Prüfung |
| `server/store.test.ts`, `server/backup.test.ts` | Datei-Migration von v1 bis zur aktuellen `DB_VERSION` (`server/schema.ts`), Rücksetzen wiederkehrender Aufgaben; tägliche Sicherung, Wiederherstellung bei defekter Datei, Downgrade-Schutz |
| `server/permissions.test.ts` | **Rechte-Matrix:** jede API-Route × jede Rolle (ohne Login, Wand-Display, Eltern, Admin). Neue Route ohne Eintrag ⇒ Test rot |
| `server/robustness.test.ts` | kaputte/feindliche Eingaben an **jede** Schreib-Route: nie 500, keine Prototyp-Verschmutzung, Datei bleibt gültig |
| `server/net.test.ts` | SSRF-Schutz: private Adressen in jeder Schreibweise (IPv4-in-IPv6, NAT64, 6to4, Teredo), Weiterleitungen, Größenlimit |
| `server/plans-birthdays.test.ts`, `shared/birthdays.test.ts` | Stundenplan „gilt ab“ (Auswahl je Woche, Ersetzen ohne Überschreiben fremder Pläne, max. 3), Geburtstage (Alter, 29.02., Jahreswechsel, Prüfung) |
| `server/pause.test.ts`, `shared/todos.test.ts` | Serien in den Schulferien pausieren (mit Ferien-Daten), monatliche Aufgaben, wann Erledigtes wieder offen wird |
| `server/admin.test.ts`, `server/sync-routes.test.ts`, `server/stream.test.ts` | Nutzerverwaltung (letzter Admin, Sitzungen beenden), Export ohne Geheimnisse; OAuth-state, CalDAV-Prüfung, Kalender-Limit; Live-Updates, Trennung, kein Speicherleck |
| `server/source.test.ts`, `shared/text.test.ts` | keine unsichtbaren Steuer-/Richtungszeichen im Quelltext („Trojan Source“); Texteingaben bereinigen (Zufallstests) |
| `server/api.test.ts` | Ende-zu-Ende über die echte App: Rollen, CSRF, Tokens, 5-Kalender-Limit, Profil, Suche, Export |
| `server/security.test.ts` | Einrichtungscode (Format, Bremse, gleichzeitige Anfragen), Login-Bremse pro Benutzer, Proxy-IP, Cookie-Verlängerung, SSRF/DNS-Rebinding |
| `server/routes.test.ts` | jeder API-Bereich: Einstellungen, Personen (Löschen kaskadiert), Kalender-Konten, Serien/Auslassen, Aufgaben, Suche, Fotos, Stundenplan |
| `server/events.test.ts` | Termin-Validierung (Personen, Serien, ungültige Daten wie 30.02.) |
| `shared/{recurrence,providers,dates}.test.ts` | Serien (Sommerzeit, Monatsende, Ausnahmen), Anbieter-Erkennung Gmail/Outlook/iCloud, Datumsprüfung |
| `server/sync/*.test.ts` | Sync ohne Netz: Google und Outlook simuliert (anlegen, Serie, löschen, Token erneuern, Abgleich – Outlook in `server/sync/outlook-sync.test.ts`), CalDAV/iCloud simuliert (Kalender finden, ETag, keine Zugangsdaten an fremde Adressen), Google/Microsoft-Formate, iCal-Erzeugung (Sommerzeit, EXDATE), XML, OAuth (PKCE, state) |
| `server/docs.test.ts` | Doku ehrlich halten: genannte Dateien existieren, jede Route steht in API.md, `.env.example` ↔ Code |
| `shared/{holidays,timetable}.test.ts`, `server/holidays.test.ts` | Feiertagsregeln aller Länder (Ostern, Stichtage), Schulferien mehrerer Länder zu Abschnitten zusammenfassen, OpenHolidays simuliert (Filter, Zwischenspeicher, Rückfall), Stundenplan-Prüfung |
| `shared/image.test.ts` | Foto-Erkennung per Magic Bytes, Zuschnitt |
| `src/lib/*.test.ts`, `src/ctx.test.ts` | Zeiträume (inkl. Tagesansicht), Monats-Balken für mehrtägige Termine, Raster-Layout, Termin-Formular (Serien, Dauer, Mitternacht), Beteiligte, Sprung in den Stundenplan-Editor, Personen-Filter, Design-Logik, Wettercodes |

```bash
npm test                              # alle
npm run test:coverage                 # mit Abdeckung (Bericht: coverage/index.html)
npx vitest run server/api.test.ts     # eine Datei
npx vitest -t "CSRF"                  # nach Name
npm run test:watch                    # beim Entwickeln
```

**Abdeckung:** `npm run check` bricht ab, wenn sie unter die Schwellen in `vitest.config.ts` fällt (Anweisungen 95 %, Zweige 90 %, Funktionen 95 %, Zeilen 97 %; knapp unter dem erreichten Stand, Dez. 2026). Schwellen nur anheben, nie senken.

**Harness** (`server/test-utils.ts`): `testApp()` startet die App mit frischer Datenbank in einem Temp-Ordner (kein Netzwerk).
Helfer: `setupAdmin()`, `userCookie(admin, name, rolle)`, `call(methode, pfad, {body, cookie, token})`.

```ts
const t = testApp();
const admin = await t.setupAdmin();
const r = await t.call('POST', '/events', { cookie: admin, body: { title: 'Test', start, end } });
expect(r.status).toBe(201);
```

## Oberflächen-Tests (Playwright)

Die Oberflächen-Tests prüfen im echten Browser, was Unit-Tests nicht sehen – je Bereich eine Datei:
`e2e/<bereich>.spec.ts` – z. B. Kalender (dazu `e2e/kalender-woche.spec.ts` und `e2e/kalender-termine.spec.ts`), Aufgaben, Einstellungen, Stundenplan, App, `e2e/wand.spec.ts` (Wand-iPad: abhaken ja, löschen und ziehen nein, „Mein Tag“), Urlaub, `e2e/nummern.spec.ts` („Lokales“), `e2e/offline.spec.ts` (letzter Stand bei Ausfall, Abmelden löscht ihn vom Gerät), `e2e/live.spec.ts` (Änderung am Handy erscheint ohne Neuladen am Wand-iPad), `e2e/barrierefrei.spec.ts` (Tippflächen ≥ 44 px, Beschriftungen, Fokus, Fenster), `e2e/barrierefrei-bereiche.spec.ts` (jeder Knopf mit Namen und Tippflächen in allen Bereichen samt Schule, Vorfreude, Lokales, „Mein Tag“; jedes Fenster modal, Escape, Fokus zurück; Prüfhilfen `e2e/a11y.ts`), `e2e/kontrast.spec.ts` (jede Schrift ≥ 4,5:1 in hell und dunkel); freiwilliger Bildvergleich in `e2e/visual.spec.ts` (siehe unten).
`e2e/setup.ts` startet dafür einen eigenen Server mit leerer Datenbank (Port 8790), legt Testdaten an und merkt sich diesen Stand. Der Verwalter ist dort „Nutzer 2“ (wie `setupAdmin()` in `server/test-utils.ts`), „Nutzer 1“ und „Nutzer 3“ zählen als Kinder.
**Jede Datei beginnt mit genau diesem Stand** (`freshData()` aus `e2e/helpers.ts`) – Reste anderer Dateien stören nicht mehr.
Das Zurücksetzen (`POST /api/test/reset`), Merken des Ausgangsstands (`/api/test/snapshot`) und Vorgeben von Schulferien (`POST /api/test/holidays`, weil OpenHolidays im Test nicht erreichbar ist) gibt es nur im Testbetrieb (`KOMPASS_E2E=1`, setzt `setup.ts`) und nur für Admins.
Neue Tests: in die passende Datei, Hilfen (`IPAD`, `IPHONE`, `chooseView`, `addEventToday` …) aus `e2e/helpers.ts`.
**Wackler:** In GitHub läuft ein gescheiterter Browser-Test einmal neu. Was erst im zweiten Anlauf besteht, meldet `scripts/flaky.ts` als Warnung und in der Zusammenfassung des Laufs – Ursache suchen, nie abschalten.
**Keine festen Wartezeiten** (`waitForTimeout`) vor einer Prüfung: bei langsamem Rechner ist sonst noch nichts passiert und der Test fälschlich grün.
- „Ist nicht da“ erst nach einem sichtbaren Zeichen, dass die Seite fertig ist (z. B. eine andere Karte derselben Liste).
- „Es ging keine Anfrage ab“: `trackFetches(page)` vor `page.goto`, danach `fetchCount(page, /^DELETE \/api\/…/)`.
- Fristen (z. B. 6 s für „Rückgängig“): `page.clock.install(…)` vor `page.goto`, dann `page.clock.runFor(UNDO_MS + 500)` statt echt zu warten.
- Uhrzeit: **Feste Uhr** (`scripts/testClock.ts`): Unit-Tests, Testlauf und Testserver stehen auf Mi 09.12.2026, 12:00, der Browser startet jeden Test auf 12:00 desselben Tages (`noon()`). In Browser-Tests `now()` aus `e2e/clock.ts` statt `new Date()` (eslint achtet darauf). `playwright.config.ts` stellt Testlauf, Server und Browser auf eine Zone (`E2E_ZONE`), damit `setHours(…)` überall dieselbe Uhrzeit meint – auch auf einem Rechner in UTC.
- Anderer Tag zum Gegenprüfen (nach Änderungen an Datum oder Uhrzeit): `TEST_NOW=2026-12-31T23:00 npm run e2e` (der Lauf soll nicht über Mitternacht gehen, die Testtermine liegen auf dem Starttag), echte Uhr mit `TEST_NOW=echt`.
- Weitere Seiten im selben Test (`browser.newContext`): `preparePage(page)` stellt Uhr und Internet-Sperre ein wie bei der Hauptseite.
- Bewegungen: `settled(page)` wartet, bis alle Übergänge zu Ende sind. Termin ziehen: `grab(page, blk)`.
- Testdaten vor `page.goto` anlegen (`seedEventToday`, `adminApi`), nicht danach mit `page.reload()`: Safaris Technik bricht das Neuladen sonst manchmal ab.
- Kein Internet: `scripts/testServer.ts` und `e2e/helpers.ts` sperren fremde Adressen, Antworten mit `page.route` vorgeben.

### Bilder für die README

`E2E_CHROMIUM=<pfad> npm run readme:bilder` nimmt `docs/img/*.png` neu auf (`e2e/readme-bilder.spec.ts`: erfundene Termine, feste
Uhrzeit, echte Schrift der App). Nach jeder sichtbar geänderten Optik an Startseite oder Woche ausführen und die Bilder ansehen.

### Bildvergleich (freiwillig, ausgelagert)

`e2e/visual.spec.ts` vergleicht Woche, Monat, iPhone-Liste, Aufgaben und Einstellungen mit gespeicherten Referenzbildern
(`e2e/visual.spec.ts-snapshots/`). **Er ist nicht Teil der Prüfungen:** `npm run e2e` und „Check“ in GitHub lassen ihn aus
(`testIgnore` in `playwright.config.ts`), damit wechselnde Schriftglättung, fehlende Bilder oder ein hängender Ablauf `main`
nie rot machen. Wer eine Optik-Änderung zusätzlich gegen die Bilder prüfen will, startet ihn bewusst:
- lokal (nur Linux, andere Schriftglättung auf dem Mac): `E2E_CHROMIUM=<pfad> npm run e2e:bildvergleich`, Bilder erneuern mit `npm run e2e:bilder`
- GitHub: Actions → „Bildvergleich (freiwillig)“ → *Run workflow* auf dem Zweig (`.github/workflows/bilder.yml`); mit Haken
  „erneuern“ entstehen neue `*-ci.png`. Ergebnis und Bilder liegen im Artefakt `bildvergleich`, committet wird nichts.

Feste Uhrzeit (Mi 13.03.2030, 10:30) und eigene Termine ⇒ jedes Bild ist jedes Mal gleich. Bilder je Umgebung:
`*-ci.png` (GitHub Actions) und `*-lokal.png` (vorinstalliertes Chromium über `E2E_CHROMIUM`). Veraltete Bilder stören nichts.

**Optik-Änderungen** laufen trotzdem über einen eigenen Zweig und Pull Request: Zweig pushen ⇒ PR öffnen ⇒ „Check“ grün ⇒
über den PR übernehmen (GitHub „Squash and merge“). Hat sich `main` inzwischen bewegt, führt GitHub selbst zusammen und der
Check auf `main` prüft das Ergebnis. Ein Bildvergleich ist dafür nicht nötig; Screenshots iPad/iPhone ansehen reicht.

**Schneller:** In GitHub laufen die Oberflächen-Tests in vier Teilen gleichzeitig (`--shard=1/4` … `4/4`, je mit eigenem Testserver);
lokal geht dasselbe mit `npm run e2e -- --shard=1/4`, mehrere gleichzeitig mit eigenem Anschluss je Teil (`E2E_PORT=8791 …`).

Schlägt ein Browser-Test fehl, liegen Screenshots im Artefakt `playwright-ergebnisse`.

**Safaris Technik (WebKit):** Wichtige Tests tragen `{ tag: '@safari' }` und laufen in GitHub zusätzlich als eigener Teil
`e2e (Safari 1)`/`(Safari 2)` (`npm run e2e:safari`), gleichzeitig mit den vier Chrome-Teilen – so dauert die Prüfung kaum länger. Markiert
sind Abläufe, die am Wand-iPad und iPhone zählen (Kopfzeile, Kalender, Aufgaben, Wand-iPad, Musik, Einstellungen, Offline);
höchstens so viele, dass ein Safari-Teil nicht länger braucht als ein Chrome-Teil. Tests, die auf Daten eines früheren Tests derselben Datei aufbauen, nicht markieren (der Safari-Lauf überspringt die unmarkierten). Ohne Service Worker (WebKit leitet dessen Abrufe nicht über `page.route` um). Playwrights WebKit ist neuer als Safari 16:
fehlende Funktionen des alten iPads prüft `e2e/altes-safari.spec.ts` (nimmt sie im Browser weg). Lokal braucht der Lauf
`npx playwright install webkit`.

**Python-Teile** (Mithören, Vorlesestimme): `.github/workflows/python.yml` prüft bei Änderungen dort und jeden Montag die beiden
Paketlisten auf bekannte Sicherheitslücken und lässt `scripts/listen_test.py` laufen (nachgemachter Sender, echte Pakete, ohne
Sprachmodell). Keine Pflichtprüfung. Ob ein echter Sender und die Erkennung selbst gehen, zeigt nur der Server.

**Maus und Trackpad** (`e2e/maus.spec.ts`, `expectWheelScrolls` in `e2e/helpers.ts`): Das Mausrad über einem Kindelement
(Termin, Cover, Schalter) muss die Fläche darüber scrollen.

### Am echten iPad prüfen (nach größeren Änderungen, ca. 5 Minuten)

Was kein Test sieht: echtes Safari 16, echte Finger, echte Quellen. Nach `kompass-update` am Wand-iPad:

1. App neu öffnen: Uhr, Wetter und Termine erscheinen, kein Hinweis „Verbindung“.
2. Kalender: Woche hin und her wischen, im Raster hoch- und runterscrollen (auch über einem Termin), einen Termin öffnen und schließen.
3. Neuen Termin anlegen und wieder löschen, „Rückgängig“ antippen.
4. Aufgaben: eine abhaken und zurücknehmen; „Mein Tag“ eines Kindes öffnen.
5. Musik: einen Sender starten, Titel erscheint; im Regal über den Covern scrollen; stoppen.
6. Einstellungen öffnen, bis ganz unten scrollen, zurück zum Kalender.
7. Am iPhone: Kopfzeile in einer Zeile, Ansicht wechseln, Personen-Knopf öffnet die Auswahl.

Fällt etwas auf: kurz beschreiben (Gerät, Ansicht, was passiert ist) – daraus wird ein Test.

```bash
npx playwright install chromium   # einmalig
npm run e2e                        # baut die App und testet
```

## CI

GitHub Actions führt drei Jobs aus (öffentliches Repository: Minuten kosten nichts): `check` (wie oben, Node 22 und 26), `e2e` (Playwright, bei Fehlern mit Screenshots als Artefakt) und `e2e (Safari …)` (Safaris Technik).

Wann was läuft (`.github/workflows/check.yml`):
- **Jeder Pull Request** prüft alles (`check`, `e2e`) – auch ein reiner Doku-PR. Ein PR ist also erst grün, wenn auch die Browser-Tests bestanden sind – erst dann übernehmen.
- **Push auf `main`** prüft den übernommenen Stand noch einmal; ändert er **nur Doku** (`*.md`, `docs/`), läuft nichts. Ein bloßer Push auf einen Zweig startet keinen Lauf (dafür gibt es den PR oder „Run workflow“).
- Ein neuer Push bricht den noch laufenden Lauf desselben PRs ab – auf `main` nicht (jeder übernommene Stand wird zu Ende geprüft).
- **`main` ist geschützt** (Settings → Rules → „main schützen“): nicht löschen, kein Force-Push, Pflichtprüfungen `check (22)`, `check (26)`, `e2e (1)`, `e2e (2)` (`e2e (3)`/`(4)` und `e2e (Safari 1)`/`(2)` laufen mit und müssen ebenfalls grün sein, bis das Ruleset sie aufnimmt). Der Verwalter des Repositorys darf die Regeln umgehen (nötig für direkte Pushes auf `main`) – deshalb vor dem Übernehmen selbst prüfen, dass alle grün sind. Wer die Jobs umbenennt, passt das Ruleset mit an.

Die Browser-Tests schalten die Beispieldaten aus (`e2e/setup.ts`): Sie hängen am Wochentag und überlagerten sonst an manchen Tagen die Testtermine.

## Dependabot

`.github/dependabot.yml` prüft täglich um 6 Uhr (npm und GitHub Actions). Kleine Updates (Minor/Patch) kommen gesammelt in einem PR, große Versionssprünge (Major) einzeln; höchstens drei offene PRs je Bereich; neue Versionen erst nach drei Tagen (npm-Major nach sieben). Sicherheits-Updates kommen sofort und unabhängig davon, gebündelt in einem PR (GitHub: Settings → Advanced Security → „Grouped security updates“, an; ebenso Malware-Warnungen).

**Übernehmen:** Ein Dependabot-PR mit Minor/Patch-Updates wird wie jeder andere übernommen, sobald alle Prüfungen grün sind – ohne Rückfrage. Ein **Major**-PR wird vorher gelesen (Änderungshinweise des Pakets, betroffene Stellen im Code); erst danach übernehmen oder mit Begründung schließen. Rot ⇒ nicht übernehmen, Ursache klären.

## Smoke-Test

`npm run smoke` startet den echten Server mit leerer Datenbank auf Port 8799 und prüft Einrichtung, Login-Sperre, Termine, Suche, Auslieferung und Security-Header. Danach spielt er die Rücksicherung echt durch: verschlüsselte Sicherung am zweiten Ort → Server aus → `server/restore-cli.ts` in einen neuen Ordner → Server dort starten → Anmelden mit dem alten Passwort → die vorher angelegte Aufgabe ist da.

## Debuggen

- **Server**: Log im Terminal bzw. am Mac `~/Library/Logs/Kompass/server.log`, am Linux-Server `/var/log/kompass/server.log`. Lokal ohne echte Daten testen: `DATA_DIR=./data-test npm run dev`. Kalenderfehler: `[calendar] …` und in Einstellungen → Kalender.
- **Daten ansehen**: `data/db.json` (Server vorher stoppen, sonst wird überschrieben).
- **iPad/iPhone**: am Gerät Einstellungen → Apps → Safari → Erweitert → **Web-Inspektor** an; am Mac Safari → Entwickler → [Gerät].
- **VS Code**: Breakpoints im Server mit „JavaScript Debug Terminal“ und `npm run dev:server`.
