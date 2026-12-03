# Kompass – Arbeitsanweisung für Claude

Familien-Dashboard (iPad-Wanddisplay + iPhones), MIT. TypeScript überall: React-PWA (`src/`) + Node/Hono-Server (`server/`), gemeinsame Typen/Logik in `shared/`. Daten: `data/db.json` (gesperrt für Claude, siehe `.claude/settings.json` – echte Familiendaten).
Nutzer: **macOS** (zsh, Homebrew) – Befehle nur für macOS/Unix. UI-Texte und Doku **Deutsch**, Code-Bezeichner Englisch.

## Befehle
- `npm run check` – **Pflicht vor Abschluss**: tsc → eslint (0 Warnungen) → vitest → build → smoke-test
- `npx vitest run <datei>` – gezielt testen (schneller als alles)
- `npm run e2e` – Oberflächen-Tests im Browser (`e2e/ui.spec.ts`, iPad/iPhone); läuft auch in GitHub Actions
- `npm run dev` – Server :8787 + Vite :5173

## Karte (nur lesen, was die Aufgabe braucht)
| Thema | Dateien |
|---|---|
| Typen, neue Felder | `shared/types.ts` (+ `shared/{sync,school,api}-types.ts`), `shared/settings.ts`; Schema/Migration: `server/schema.ts` (`DB_VERSION`, `migrate`); Laden/Speichern: `server/store.ts` |
| Serien-Termine | `shared/recurrence.ts` (rein) → `server/calendar.ts` (`localEvents`) |
| Kalender-Anbieter (Gmail/Outlook/iCloud) | `shared/providers.ts` (Erkennung, Hilfetexte, Link-Fehler) |
| Zwei-Wege-Sync (Google/Microsoft/iCloud) | `server/sync/*` (Adapter je Anbieter, `service.ts`), `server/routes/{sync,syncEvents}.ts`; Ziel-Auswahl `src/lib/targets.ts`; Doku `docs/SYNC.md` |
| Feiertage/Schulferien | `shared/holidays.ts` (Regeln, Rückfall), `server/holidays.ts` (OpenHolidays + Zwischenspeicher), `settings/HolidaySettings.tsx` |
| Stundenplan | `shared/timetable.ts` (Prüfung, Fächerfarben), `server/routes/timetables.ts`, `src/components/school/*`, `src/styles/school.css` |
| Fotos | `shared/image.ts`, `server/routes/photos.ts`, `src/lib/photo.ts`, `settings/PhotoPicker.tsx` |
| Feed-Abruf / SSRF | `server/net.ts`; Parsen + Cache: `server/calendar.ts`; Demo: `server/demo.ts` |
| Login, Sitzungen, Bremse | `server/auth.ts`, `server/passwords.ts`, `server/throttle.ts` |
| API | `server/routes/<bereich>.ts` (+ `server/events.ts` Validierung), Client `src/api.ts` |
| Kalender-UI | `src/components/calendar/*` (TimeGrid, MonthGrid, AgendaList), Logik `src/lib/{date,layout}.ts` |
| Termin-Formular | `src/lib/eventForm.ts` (rein) + `src/components/event/*` |
| Aufgaben/Listen | `src/components/todos/*` |
| Kopfzeile | `src/components/header/*` |
| Einstellungen | `src/components/settings/*` (einfach: Display/Family (Personen + Kalender + Feiertage)/Account; erweitert: General/Users/Data) |
| Styles | `src/styles/{theme,components,calendar,layout,school}.css` |
| Name/Version/Repo | `shared/app.ts` + `package.json` |

Details nur bei Bedarf: `docs/ARCHITECTURE.md`, `docs/GUIDELINES.md`, `docs/API.md`, `docs/TESTING.md`, `docs/SETUP-macOS.md`, `docs/SYNC.md`.

## Regeln
1. Typen zuerst in `shared/`; reine Logik dort oder in `src/lib/` – **mit Test** daneben (`*.test.ts`).
2. Server prüft jede Eingabe und Rolle (`manage`/`adminOnly` in `routes/util.ts`); jede Änderung ruft `save('<topic>')` (Live-Sync).
3. Geheimnisse (Feed-URLs, Hashes, Tokens) nie in Antworten.
4. Datenmodell geändert ⇒ `DB_VERSION`++, Schritt in `migrate()` (`server/schema.ts`), Test in `server/store.test.ts`.
5. Dateien < ~150 Zeilen, Komponenten dünn. Keine neuen Abhängigkeiten ohne Grund (lightweight).
6. Touch-first (≥ 44 px), Ziel iPad-Safari. Löschen immer mit „Rückgängig“ statt Rückfrage.
7. Open Source: keine echten Namen/Adressen/Links – Beispiele „Nutzer 1“, „nutzer1“.
8. Fertig = `npm run check` grün. Commits: `feat:`/`fix:`/`refactor:`/`test:`/`docs:`.

## Selbstkontrolle (gegen Halluzinationen) – Pflicht
1. **Erst lesen, dann behaupten**: Datei/Funktion vor dem Ändern oder Zitieren öffnen; nie Pfade, Props, Felder oder Endpunkte aus dem Gedächtnis.
2. **Fremde APIs** (Bibliotheken, Google/Microsoft/Apple): nur nutzen, was `tsc` bestätigt oder eine aktuelle offizielle Quelle (mit Link) belegt. Unsicher ⇒ sagen, nicht raten.
3. **Jede Änderung beweisen**: Logik ⇒ Test, der vorher fehlschlägt bzw. die Lücke zeigt (Gegenprobe: Fix entfernen ⇒ Test rot); UI ⇒ Screenshot ansehen (iPad 1180×820 und iPhone 390×844) und Wichtiges als Test in `e2e/ui.spec.ts`; Bugfix ⇒ Ursache benennen.
4. **Nichts als erledigt melden, was nicht gelaufen ist**: Ausgaben von Tests/Check wirklich lesen; Zahlen (Tests, Dateien) nur aus echter Ausgabe.
5. **Abschlussbericht trennt**: *geprüft* (wie) · *nicht prüfbar* (z. B. echte Google-Konten, Netz in der Sandbox) · *offen*. Fehlendes in Screenshots erklären (z. B. kein Netz ⇒ kein Wetter), nicht übergehen.
6. **Doku = Code**: `server/docs.test.ts` prüft, dass Pfade in CLAUDE.md/docs existieren, jede Route in `docs/API.md` steht und `.env.example` zum Code passt. Rot ⇒ Doku oder Code korrigieren, Test nie abschwächen.
