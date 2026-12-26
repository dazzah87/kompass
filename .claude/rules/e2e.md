---
paths:
  - "e2e/**"
  - "playwright.config.ts"
---

# Browser-Tests

- e2e nutzen „DejaVu Sans“ (breiter als Apple-Schriften): Texte in Leisten/Knöpfen kürzen (`…`), nie überlaufen.
- Lokal: `E2E_CHROMIUM=<pfad> npx playwright test`; `page.route` aufräumen macht `e2e/helpers.ts`.
- Tests müssen an jedem Tag grün sein: Feiertage, Ferien und Wochentag einrechnen oder vorgeben (`POST /api/test/holidays`). Gesetzliche Feiertage sind in den Testdaten aus (`e2e/setup.ts`); wer sie braucht, schaltet sie im Test ein.
- Wichtige Tests mit `{ tag: '@safari' }` laufen in GitHub Actions zusätzlich mit Safaris Technik (`npm run e2e:safari`). Details: `docs/TESTING.md`.
