# Praekerly – Arbeitsanweisung für Claude

Familien-Dashboard (iPad-Wanddisplay + iPhones), Open Source (MIT). TypeScript überall, React-PWA + Node/Hono-Server, Daten in `data/db.json`.
Nutzer arbeitet auf **macOS** (zsh, Homebrew) – Befehle und Anleitungen nur für macOS/Unix schreiben. UI-Texte und Doku auf **Deutsch**.

## Befehle
- `npm run dev` – Server (:8787) + Vite (:5173) mit Hot-Reload
- `npm run check` – **vor jedem Abschluss**: tsc, eslint (0 Warnungen), vitest, build, smoke-test
- `npm test` / `npx vitest run server/api.test.ts` – Tests (gezielt laufen lassen spart Zeit)
- `npm run reset-password -- <user> <pw>` – Notfall (Server vorher stoppen)

Produktname/Version/Repo-URL: nur in `shared/app.ts` (+ `package.json`). Open Source (MIT, öffentlich auf GitHub): keine echten Namen, Adressen oder Links in Code/Tests/Doku – Beispiele heißen „Nutzer 1“, „nutzer1“. CI (`.github/workflows/check.yml`) führt `npm run check` aus.

## Wo liegt was (nur lesen, was die Aufgabe braucht)
| Aufgabe | Dateien |
|---|---|
| Datentypen / neue Felder | `shared/types.ts`, `shared/settings.ts` (+ Migration in `server/store.ts`) |
| API-Endpunkt | `server/routes/<bereich>.ts`, Client in `src/api.ts`, Test in `server/api.test.ts` |
| Login, Rollen, Sitzungen | `server/auth.ts`, `server/routes/auth.ts`, `server/routes/admin.ts` |
| Kalender-Feeds (Google/Outlook) | `server/calendar.ts` (`eventsFromIcs` rein & getestet, Abruf mit `guardedLookup` gegen SSRF) |
| Termin-Formular | `src/lib/eventForm.ts` (rein, getestet), `src/components/EventModal.tsx` |
| Kalender-Raster | `src/components/CalendarView.tsx`, `src/lib/layout.ts`, `src/lib/date.ts` |
| Einstellungen | `src/components/settings/*` (einfach: Display/Family/Account, erweitert: General/Calendars/Users/Data) |
| Design/Farben | `src/styles/index.css` (Themes oben), `shared/palette.ts` (10 Pastelltöne) |

Mehr nur bei Bedarf: `docs/ARCHITECTURE.md` (Aufbau, Datenfluss), `docs/GUIDELINES.md` (Code-Regeln), `docs/API.md`, `docs/TESTING.md`, `docs/SETUP-macOS.md`.

## Regeln (Kurzfassung von docs/GUIDELINES.md)
1. **Typen zuerst** in `shared/`; Server und App importieren dieselben Typen. Kein `any` ohne Kommentar.
2. **Server prüft alles** (Eingaben, Rollen). Neue Schreib-Routen: Rolle bedenken (`manage`/`adminOnly` aus `routes/util.ts`) und `save('<topic>')` für Live-Sync aufrufen.
3. **Geheimnisse bleiben auf dem Server**: Feed-URLs, Passwort-Hashes, Tokens nie in Antworten (Test vorhanden).
4. **Datenmodell ändern** ⇒ `DB_VERSION` erhöhen + Schritt in `migrate()` + Test in `server/store.test.ts`. Nie Daten verwerfen.
5. **Reine Logik** (Datum, Layout, Validierung) in eigene Funktionen mit Test; Komponenten bleiben dünn.
6. Dateien klein halten (< ~250 Zeilen). Lieber neue Datei im passenden Ordner.
7. Touch-first: Bedienelemente ≥ 44 px, kein Hover-only. iPad-Safari ist Zielplattform (WebKit).
8. Fertig heißt: `npm run check` grün.
