---
paths:
  - "e2e/**"
  - "playwright.config.ts"
---

# Browser-Tests

- e2e nutzen „DejaVu Sans“ (breiter als Apple-Schriften): Texte in Leisten/Knöpfen kürzen (`…`), nie überlaufen.
- Lokal: `E2E_CHROMIUM=<pfad> npx playwright test` (Cloud-Sitzung: `/opt/pw-browsers/chromium`; vorher `npm run build:ui`), einzeln mit `e2e/<bereich>.spec.ts`; `page.route` aufräumen macht `e2e/helpers.ts`.
- Feste Uhr (Mi 09.12.2026, 12:00): `now()` aus `e2e/clock.ts` statt `new Date()`, Daten vor `page.goto` anlegen, `settled(page)` statt `waitForTimeout`, weitere Seiten mit `preparePage(page)`. Trotzdem an jedem Tag grün (`TEST_NOW=…` gegenprüfen): Feiertage, Ferien und Wochentag einrechnen oder vorgeben (`POST /api/test/holidays`). Gesetzliche Feiertage sind in den Testdaten aus (`e2e/setup.ts`); wer sie braucht, schaltet sie im Test ein.
- Wichtige Tests mit `{ tag: '@safari' }` laufen in GitHub Actions zusätzlich mit Safaris Technik (`npm run e2e:safari`). Details: `docs/TESTING.md`.
