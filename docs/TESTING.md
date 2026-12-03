# Tests & Debuggen

## Prüfskript

```bash
npm run check      # tsc → eslint (0 Warnungen) → vitest → vite build → smoke-test
```

Nur wenn alles grün ist, gilt eine Änderung als fertig.

## Unit- und API-Tests (Vitest)

Tests liegen **neben dem Code** (`*.test.ts`):

| Datei | Prüft |
|---|---|
| `shared/settings.test.ts`, `shared/palette.test.ts` | Einstellungs-Validierung, Migration alter Einstellungen, Farben |
| `server/auth.test.ts` | Passwort-Hashing, Regeln |
| `server/calendar.test.ts` | iCal: Wiederholungen, Zeitzonen, Ganztägiges, Abgesagtes, URL-Prüfung |
| `server/store.test.ts` | Datei-Migration v1→v7, Rücksetzen wiederkehrender Aufgaben |
| `server/api.test.ts` | Ende-zu-Ende über die echte App: Rollen, CSRF, Tokens, 5-Kalender-Limit, Profil, Suche, Export |
| `server/security.test.ts` | Einrichtungscode (Format, Bremse, gleichzeitige Anfragen), Login-Bremse pro Benutzer, Proxy-IP, Cookie-Verlängerung, SSRF/DNS-Rebinding |
| `server/routes.test.ts` | jeder API-Bereich: Einstellungen, Personen (Löschen kaskadiert), Kalender-Konten, Serien/Auslassen, Aufgaben, Essen, Suche |
| `server/events.test.ts` | Termin-Validierung (Personen, Serien, ungültige Daten wie 30.02.) |
| `shared/{recurrence,providers,dates}.test.ts` | Serien (Sommerzeit, Monatsende, Ausnahmen), Anbieter-Erkennung Gmail/Outlook/iCloud, Datumsprüfung |
| `server/sync/*.test.ts` | Sync ohne Netz: Google simuliert (anlegen, Serie, löschen, Token erneuern, Abgleich), CalDAV/iCloud simuliert (Kalender finden, ETag, keine Zugangsdaten an fremde Adressen), Google/Microsoft-Formate, iCal-Erzeugung (Sommerzeit, EXDATE), XML, OAuth (PKCE, state) |
| `server/docs.test.ts` | Doku ehrlich halten: genannte Dateien existieren, jede Route steht in API.md, `.env.example` ↔ Code |
| `shared/{holidays,timetable}.test.ts`, `server/holidays.test.ts` | Feiertagsregeln aller Länder (Ostern, Stichtage), OpenHolidays simuliert (Filter, Zwischenspeicher, Rückfall), Stundenplan-Prüfung |
| `shared/image.test.ts` | Foto-Erkennung per Magic Bytes, Zuschnitt |
| `src/lib/*.test.ts`, `src/ctx.test.ts` | Zeiträume, Raster-Layout, Termin-Formular (Serien, Dauer, Mitternacht), Kürzel, Personen-Filter, Design-Logik, Wettercodes |

```bash
npm test                              # alle
npx vitest run server/api.test.ts     # eine Datei
npx vitest -t "CSRF"                  # nach Name
npm run test:watch                    # beim Entwickeln
```

**Harness** (`server/test-utils.ts`): `testApp()` startet die App mit frischer Datenbank in einem Temp-Ordner (kein Netzwerk).
Helfer: `setupAdmin()`, `userCookie(admin, name, rolle)`, `call(methode, pfad, {body, cookie, token})`.

```ts
const t = testApp();
const admin = await t.setupAdmin();
const r = await t.call('POST', '/events', { cookie: admin, body: { title: 'Test', start, end } });
expect(r.status).toBe(201);
```

## Oberflächen-Tests (Playwright)

`e2e/ui.spec.ts` prüft im echten Browser, was Unit-Tests nicht sehen: Woche als Startansicht, Monats-Kacheln
(nichts ragt heraus, Rest als „+N“) auf iPad quer/hochkant und iPhone, Kopfzeile ohne Überlauf, Leiste (Kalender oben, Stundenplan darunter),
„Person entfernen“ mit Rückgängig, Wand-Display darf abhaken, aber nicht löschen.
`e2e/setup.ts` startet dafür einen eigenen Server mit leerer Datenbank (Port 8790) und legt Testdaten an.

```bash
npx playwright install chromium   # einmalig
npm run e2e                        # baut die App und testet
```

## CI

GitHub Actions führt zwei Jobs aus: `check` (wie oben) und `e2e` (Playwright, bei Fehlern mit Screenshots als Artefakt).

`.github/workflows/check.yml` führt bei jedem Push und Pull Request `npm run check` auf GitHub aus (Ubuntu, Node aus `.nvmrc`). Dependabot schlägt wöchentlich Updates vor.

## Smoke-Test

`npm run smoke` startet den echten Server mit leerer Datenbank auf Port 8799 und prüft Einrichtung, Login-Sperre, Termine, Suche, Auslieferung und Security-Header.

## Debuggen

- **Server**: Log im Terminal bzw. `~/Library/Logs/Kompass/server.log`. Kalenderfehler: `[calendar] …` und in Einstellungen → Kalender.
- **Daten ansehen**: `data/db.json` (Server vorher stoppen, sonst wird überschrieben).
- **iPad/iPhone**: am Gerät Einstellungen → Apps → Safari → Erweitert → **Web-Inspektor** an; am Mac Safari → Entwickler → [Gerät].
- **VS Code**: Breakpoints im Server mit „JavaScript Debug Terminal“ und `npm run dev:server`.
