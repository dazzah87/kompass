---
paths:
  - "server/**"
  - "shared/**"
---

# Server und Datenmodell

- Server prüft jede Eingabe (`json(…)`/`query(…)` aus `server/validate.ts`) und Rolle (`manage`/`adminOnly`); jede Änderung ruft `save('<topic>')` (Live-Sync).
- Neue Hintergrundaufgabe nur über `startJob` (`server/schedule.ts`); neues Geheimnis in db.json nur über die Liste in `server/sealed.ts`; Netzfehler über `isNetworkError`/`errorKind`.
- Datenmodell geändert ⇒ `DB_VERSION`++, Schritt in `STEPS`, Test in `server/store.test.ts`.
- Server läuft mit Nodes eingebautem TypeScript: relative Imports **mit `.ts`**, keine `enum`/Parameter-Properties, `import type` für Typen.
- Sandbox ohne Netz zu Google/Microsoft/Apple/OpenHolidays/Open-Meteo: simuliert testen, als *nicht prüfbar* nennen.

## Plugins (wo sie Mehrwert bringen, im Bericht nennen)
- Speichern, Sicherung, Login/PIN, Routen: `backend-design:security-reviewer` auf den Diff; bei Sicherung/Speichern/Abruf auch `backend-design:incident-thinker`; `DB_VERSION`++ ⇒ `backend-design:migration-safety`.
- PRs mit Server-Änderung: `pr-review-toolkit:silent-failure-hunter` bei `try`/`catch` und Rückfallwerten.
- Nach größeren Server-Änderungen zusätzlich `/security-review` über den ganzen Zweig (in Claude Code eingebaut).
