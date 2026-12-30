# Code-Richtlinien

Ziel: Code, den man in einem Jahr noch versteht, und Änderungen, die nichts anderes kaputt machen.

## Allgemein
- **TypeScript strict**, kein `any` ohne begründenden Kommentar. Typen für Server und App in `shared/`.
- **Klein und fokussiert**: eine Datei, eine Aufgabe; höchstens 250 Zeilen formatiert, Richtwert < 150 (sonst aufteilen, Re-Exporte für stabile Importe). Gezählt wird am formatierten Code (`scripts/size.test.ts`).
- **Nichts auf Vorrat**: `export` nur, was eine andere Datei braucht; Ungenutztes löschen (`scripts/unused.test.ts` prüft Exporte, Stil-Namen, Design-Werte und API-Aufrufe).
- **Reine Funktionen** für Logik (Datum, Layout, Validierung, Parsing) in `shared/` oder `src/lib/`, jeweils mit Test.
- **Benennung**: Code auf Englisch, UI-Texte und Kommentare auf Deutsch. Kommentare erklären das *Warum*.
- Formatierung: Prettier (`.prettierrc.json`: 140 Zeichen, einfache Anführungszeichen, Semikolons). `npm run check` prüft alle Code- und CSS-Dateien, `npm run format` formatiert sie.

## Server
- Jede Eingabe prüfen – zweistufig:
  1. **Form** zentral (`server/validate.ts`): `json({ title: f.string(), done: f.boolean(), memberId: f.ref() … })` – nur beschriebene Felder kommen durch, falscher Typ oder unbekannter Wert ⇒ 400 mit dem Namen des Felds. Für Strukturen mit eigener ausführlicher Prüfung (Termin, Einstellungen, Stundenplan) `whole<T>()`; Felder, deren falscher Typ eine klare Meldung braucht (Rolle, Passwort), `f.nested<T>()`.
  2. **Inhalt** in der Route (`routes/util.ts`: `str`, `isColor`, `isDateKey`, `memberRef`). Ungültiges mit 400 + deutscher Meldung.
- Routen verkettet schreiben (`new Hono<Env>().get(…).post(…)`) und in `server/routes/index.ts` einhängen: so wird die Form zum **Vertrag** – `src/api.ts` bekommt Eingabe- und Antwort-Typen direkt vom Server, Abweichungen meldet `tsc`.
- Rechte explizit: `manage` (Eltern+Admin) oder `adminOnly` pro Route. Standard für Familien-Daten: alle angemeldeten Rollen.
- Nach Änderungen `save('<topic>')` → Live-Sync. Geheimnisse (URLs, Hashes, Tokens) nie ausgeben.
- Datenmodell geändert ⇒ `DB_VERSION` + Schritt in `STEPS` (`server/migrations.ts`) + Test. Daten nie still verwerfen.
  Auch neue *optionale* Felder brauchen die höhere Version (Schritt `versionOnly`): Sonst lädt eine ältere Version beim Rückweg die Datei und verwirft beim Speichern, was sie nicht kennt. Keine höhere Version nötig ist nur, wenn sich am gespeicherten Aufbau nichts ändert (z. B. neue Route, neue Anzeige).
- Externe Abrufe nur über `server/net.ts` (`request`): Timeout, Größenlimit, nur `https`, SSRF-Schutz beim Verbindungsaufbau. Zugangsdaten nie an fremde Hosts (siehe `sameSite` in `server/sync/caldav.ts`).
- **Fremde Dienste** (Kalender, Ferien, Cookidoo, Plex, Radio – offiziell oder inoffiziell) können jederzeit ausfallen oder ihr Format ändern. Darum immer:
  1. **Nie Daten löschen wegen einer unerwarteten Antwort.** Leere oder unbekannte Antwort ⇒ letzten guten Stand behalten und Fehler melden (Beispiele: Schulferien bleiben bei leerer Antwort, Cookidoo stoppt bei unbekanntem Eintrag, `server/sourceStatus.ts`).
  2. **Ausfall sichtbar machen:** als Hinweis am Zahnrad mit Weg zur Behebung (`shared/problems.ts`), nicht nur im Protokoll.
  3. **Bremsen respektieren:** bei Drosselung pausieren (`server/sync/backoff.ts`), höchstens so oft fragen, wie der Dienst erlaubt.
  4. **Inoffizielle Anbindungen** nur, wenn es keine offizielle gibt; Passwort nie speichern (nur Sitzungs-Token, verschlüsselt), Fehler mit Klartext „Anbieter hat etwas geändert“, und in `README.md` → Datenschutz eintragen.

## Frontend
- Daten nur über `src/hooks/` (React Query: `queries.ts`, `mutations.ts`, `live.ts`, `time.ts`) und `src/api.ts`. Optimistische Updates dort, wo Tippen sofort wirken soll (Abhaken).
- Globaler Zustand über `ctx.ts`; Geräte-Einstellungen über `prefs`.
- Touch-first: Ziele ≥ 44 px, `.press` für Feedback, keine Hover-Abhängigkeit. Testen in iPad-Größe (1180×820, hochkant 820×1180) und iPhone (390×844).
- Löschen mit „Rückgängig“ (Toast) statt Bestätigungsfenster – überall derselbe Ablauf: `useUndo()` in `src/useUndo.ts` (Logik `src/lib/undo.ts`). `later(key, text, commit)` blendet aus und führt nach 6 s aus (beim Verlassen der Seite sofort); `after(text, revert)` für schon Geschehenes (z. B. Verschieben). Gelöschte Termine/Aufgaben blenden `useEvents`/`useTodos` selbst aus.
- Farben nur über CSS-Variablen; Personenfarbe als `--c`, kräftige Variante automatisch `--cs`. Feste Werte, die in jedem Design gleich sind (Petrol `--petrol`, Schrift auf Messing `--on-brass`, Schleier hinter Fenstern `--scrim`, Uhr im Ruhemodus `--quiet-text`), stehen ebenfalls in `src/styles/theme/values.css`; feste Farben im CSS nur für Markenfarben der Kalender-Anbieter.
- Emojis nur bei Inhalten: was die Familie selbst wählt (Personen-Symbol, Belohnungen, Vorlagen), im Kinderbereich („Mein Tag“, Sterne, Expedition, Feiern). Bedienung (Leiste, Kopfzeile, Knöpfe, Menüs, Einstellungen, Formulare, Warnungen, Zustände) nur mit Lucide-Symbolen – z. B. `AlertTriangle` statt ⚠.
- Symbole (Lucide) nur in den Größen 12 (neben 12-px-Text), 14, 16, 20, 24, 28 px, große Anzeigen 56/64 px – geprüft von `src/components/iconSizes.test.ts`. Strichstärke Standard (2); Ausnahmen nur mit Bedeutung: Plus im Neu-Knopf 2,6, kleiner Haken 3,5, Wetter groß 1,5. Personen-Streifen als runder Strich in der Karte mit `u-stripe`/`u-stripe-l` (`src/styles/utils.css`), Breite `--stripe` (4 px: kleine Kärtchen in Woche/Monat, Leisten, Hinweise) und `--stripe-l` (6 px: große Karten und Listen wie Agenda, Termin-Details, Vorfreude, Lokales, Erinnerungen).
- Bewegung der Bedienung über `--dur-fast` (0,15 s: Schalter, Menüs, Knöpfe), `--dur` (0,2 s: Fenster, Wischen, Blättern, Hinweise) und `--dur-slow` (0,4 s: Balken) mit `--ease` (weich auslaufend, `cubic-bezier(0.2, 0.7, 0.2, 1)`); Feiern in „Mein Tag“, Ruhemodus und Drehen haben eigene Zeiten. Drücken, Fenster, Menüs und Meldungen stehen in `src/styles/motion.css`: Jeder `button` und Link gibt dort beim Drücken von selbst nach oder wird blasser, neue brauchen nichts. Listen, deren Zeilen sich umordnen, nutzen `GlideList` (Zeilen mit `data-glide`), Umschalter und Reiter `SlideMark` statt eines `div` (Bewegung `src/lib/glide.ts`). Bei „Bewegung reduzieren“ setzt `theme.css` alle `--dur-*` auf 0,01 s. Scrollen aus dem Code fragt `reducedMotion()` (`src/lib/starFlight.ts`). Geprüft von `src/styles/scale.test.ts`.
- Design-Werte aus `src/styles/theme/values.css` statt fester Zahlen: Abstand `--space-xs … 3xl` (4-px-Raster: 4, 8, 12, 16, 20, 24, 32 px; `--space-hair` 2 px nur in engen Chips und Plaketten), Rundung nach „Fläche & Kreis“: Chips, Karten, Flächen `--radius-sm/md/lg` (6, 10, 12 px), alles zum Antippen und Plaketten `--radius-pill` (Pille/Kreis), Eingabefelder wie Karten (nur die Suche ganz rund) mit Rand `--field-line` (≥ 3:1), Flächen getönt (`--soft`) ohne Rahmen, Karten darauf mit `--line-2` und `--shadow-sm`, Personen rund; „Mein Tag“ der Kinder weich (6, 14, 20 px), Schrift `--fs-xs … 2xl` (12, 14, 16, 18, 22, 32 px; 12 px nur an den festen Stellen in `src/styles/fontXs.test.ts`, nie in „Mein Tag“) (Text; Symbole/Emojis dürfen eigene Größen haben), Stärke `--fw-light/medium/semibold/bold/heavy/black`, Zeilenhöhe `--lh-tight/snug/body` (1,15 · 1,2 · 1,45; `1` für Symbole und Plaketten), Umbruch `text-wrap: balance` für Hinweise und Titel mit wenigen Zeilen (ältere Safari umbrechen wie bisher), Buchstabenabstand `--ls-tight/wide/caps` (−0,015 · 0,04 · 0,08 em), Farbe Schulferien `--school`, Platz unter dem Neu-Knopf `--fab-room`, Ebenen `--z-…`. Ausnahmen nur 0/1 px (Haarlinie) und Anzeigen ab 30 px – geprüft von `src/styles/scale.test.ts`.
- Tippflächen unter 44 px: in `src/styles/touch.css` in die `:is(…)`-Liste aufnehmen (unsichtbarer Rand), Fokus-Ring nicht mit `outline: none` abschalten. Fenster immer über `Modal` aus `src/components/ui.tsx` (natives `<dialog>`), Eingabefelder mit `Field`/`FieldGroup` beschriften. `e2e/barrierefrei.spec.ts` und `e2e/barrierefrei-bereiche.spec.ts` prüfen das – auch, dass jeder Knopf einen Namen hat (Symbol-Knopf ⇒ `aria-label`).
- Barrierearm: Buttons mit `aria-label`, wenn nur ein Icon sichtbar ist.

## Tests & Abschluss
- Neues Verhalten ⇒ Test (API-Verhalten in `server/routes.test.ts` / `server/api.test.ts`, Logik als Unit-Test, Oberfläche in der passenden `e2e/<bereich>.spec.ts`).
- Bugfix ⇒ zuerst Test, der den Fehler zeigt; Gegenprobe: ohne Fix muss er rot sein.
- Elemente finden über Rolle und Namen (`getByRole('button', { name: … })`, Beschriftung), für reine Struktur `data-testid`. Wörtliche Texte nur prüfen, wenn der Text selbst die Regel ist (z. B. „noch 3-mal schlafen“) – sonst macht jede Umformulierung Tests rot.
- Komponenten mit eigener Logik (Tastenfeld, Formular-Regeln) bei Änderungen gezielt mit Testing Library testen (`*.test.tsx` neben der Datei, Umgebung `happy-dom`); Aussehen und Abläufe bleiben in `e2e/`.
- `npm run check` muss grün sein. Keine `eslint-disable` ohne Begründung im Kommentar. Ein Promise braucht `await`, `.catch` oder ein bewusstes `void` (eslint `no-floating-promises`); Änderungen am Server laufen über `useMutation`, dann meldet sich ein Fehler von selbst.

## Git
- Kleine Commits, Präfix: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `build:` (Abhängigkeiten, CI). `data/` und `.env` niemals committen.
