# Mitmachen

Danke fürs Interesse! Kompass ist ein kleines, selbst gehostetes Familienprojekt – Ideen, Fehlermeldungen und Pull Requests sind willkommen.

## Fehler melden oder Wunsch äußern
Über **Issues → New issue** (Vorlagen „Fehler“ bzw. „Wunsch“). Das Repository ist derzeit privat – mitmachen können nur eingeladene Personen. Bitte **keine echten Namen, Termine, Kalender-Links oder Tokens** in Issues, Screenshots oder Logs – Beispiele mit „Nutzer 1“.
Sicherheitslücken bitte **nicht** öffentlich, sondern wie in [SECURITY.md](SECURITY.md) beschrieben.

## Entwickeln
```bash
npm install
npm run dev          # http://localhost:5173 (Server :8787)
npm run check        # Typen, Lint, Tests, Build, Smoke-Test – muss grün sein
npm run e2e          # Browser-Tests (einmalig: npx playwright install chromium); Bildvergleich freiwillig: npm run e2e:bildvergleich
```
Regeln: [docs/GUIDELINES.md](docs/GUIDELINES.md). Kurz: Typen in `shared/`, reine Logik mit Test, Server prüft jede Eingabe und Rolle,
Dateien unter ~150 Zeilen, Touch-first (≥ 44 px), UI-Texte auf Deutsch, Code auf Englisch, keine neuen Abhängigkeiten ohne Grund.

## Pull Requests
- Klein und fokussiert; Commit-Präfixe `feat:` `fix:` `refactor:` `test:` `docs:` `build:` (Abhängigkeiten, GitHub Actions, Dependabot).
- Neues Verhalten ⇒ Test; Bugfix ⇒ Test, der ohne den Fix fehlschlägt; Oberfläche ⇒ Screenshot iPad + iPhone im PR.
- Datenmodell geändert ⇒ `DB_VERSION` + Schritt in `STEPS` (`server/migrations.ts`) + Test (`server/store.test.ts`).
- GitHub Actions (`check` und `e2e`) müssen grün sein.
- Mit KI geschrieben (z. B. Claude, Copilot)? Gern – bitte im PR kurz angeben. Es gelten dieselben Regeln und Prüfungen; Kompass selbst wird größtenteils mit Claude entwickelt (siehe [README → KI-Hinweis](README.md#ki-hinweis)).
