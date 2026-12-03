# Code-Richtlinien

Ziel: Code, den man in einem Jahr noch versteht, und Änderungen, die nichts anderes kaputt machen.

## Allgemein
- **TypeScript strict**, kein `any` ohne begründenden Kommentar. Typen für Server und App in `shared/`.
- **Klein und fokussiert**: eine Datei, eine Aufgabe; Richtwert < 250 Zeilen. Komponenten > 150 Zeilen aufteilen.
- **Reine Funktionen** für Logik (Datum, Layout, Validierung, Parsing) in `shared/` oder `src/lib/`, jeweils mit Test.
- **Benennung**: Code auf Englisch, UI-Texte und Kommentare auf Deutsch. Kommentare erklären das *Warum*.
- Formatierung: 2 Leerzeichen, einfache Anführungszeichen, Semikolons, max. 140 Zeichen pro Zeile (`.editorconfig`).

## Server
- Jede Eingabe prüfen (`routes/util.ts`: `str`, `isColor`, `isDateKey`, `memberRef`). Unbekanntes ignorieren, Ungültiges mit 400 + deutscher Meldung.
- Rechte explizit: `manage` (Eltern+Admin) oder `adminOnly` pro Route. Standard für Familien-Daten: alle angemeldeten Rollen.
- Nach Änderungen `save('<topic>')` → Live-Sync. Geheimnisse (URLs, Hashes, Tokens) nie ausgeben.
- Datenmodell geändert ⇒ `DB_VERSION` + `migrate()` + Test. Daten nie still verwerfen.
- Externe Abrufe: Timeout, Größenlimit, nur `https`, SSRF-Schutz (siehe `calendar.ts`).

## Frontend
- Daten nur über `src/hooks.ts` (React Query) und `src/api.ts`. Optimistische Updates dort, wo Tippen sofort wirken soll (Abhaken).
- Globaler Zustand über `ctx.ts`; Geräte-Einstellungen über `prefs`.
- Touch-first: Ziele ≥ 44 px, `.press` für Feedback, keine Hover-Abhängigkeit. Testen in iPad-Größe (1180×820) und iPhone (390×844).
- Farben nur über CSS-Variablen; Personenfarbe als `--c`, kräftige Variante automatisch `--cs`.
- Barrierearm: Buttons mit `aria-label`, wenn nur ein Icon sichtbar ist.

## Tests & Abschluss
- Neues Verhalten ⇒ Test (API-Verhalten in `server/api.test.ts`, Logik als Unit-Test).
- Bugfix ⇒ zuerst Test, der den Fehler zeigt.
- `npm run check` muss grün sein. Keine `eslint-disable` ohne Begründung im Kommentar.

## Git
- Kleine Commits, Präfix: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`. `data/` und `.env` niemals committen.
