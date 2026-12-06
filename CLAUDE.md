# Kompass – Arbeitsanweisung für Claude

Familien-Dashboard (iPad-Wanddisplay + iPhones), MIT. Node 26 LTS (mind. 22.18). TypeScript überall: React-PWA (`src/`) + Node/Hono-Server (`server/`), gemeinsame Typen/Logik in `shared/`. Daten: `data/db.json` (gesperrt für Claude, siehe `.claude/settings.json` – echte Familiendaten).
Nutzer: **macOS** (zsh, Homebrew), Projekt unter `~/Developer/Kompass`, läuft als launchd-Dienst. Befehle nur für macOS/Unix.
UI-Texte und Doku **Deutsch**, Code-Bezeichner Englisch. Antworten an den Nutzer: Deutsch, knapp, ohne Fachjargon.

## Befehle
- `npm run check` – **Pflicht vor Abschluss**: tsc → eslint (0 Warnungen) → vitest mit Abdeckungs-Schwellen → build → Startpaket-Größe (sonst über `lazy.tsx` auslagern) → smoke-test
- `npx vitest run <datei>` – gezielt testen (schneller als alles)
- `npm run e2e` – Oberflächen-Tests im Browser (`e2e/*.spec.ts` je Bereich, Hilfen in `e2e/helpers.ts`, iPad/iPhone); läuft auch in GitHub Actions
- `npm run dev` – Server :8787 + Vite :5173
- `npm run icons` – App-Icons (PNG) aus `public/icon.svg` neu erzeugen (`scripts/icons.ts`)
- Update beim Nutzer (am Ende nennen, wenn Server-/UI-Code geändert): `cd ~/Developer/Kompass && npm run update` (`scripts/update.sh`: setzt von npm umgeschriebene `package-lock.json` zurück → holen → `npm ci` → bauen → Dienst neu starten → prüft per `/api/health`-Startzeit, dass die NEUE Version antwortet)

## Karte (nur lesen, was die Aufgabe braucht)
| Thema | Dateien |
|---|---|
| Typen, neue Felder | `shared/types.ts` (+ `shared/{sync,school,api,todo}-types.ts`), `shared/settings.ts`; Schema: `server/schema.ts` (`DB_VERSION`); Migration: `server/migrations.ts` (`STEPS`); Laden/Speichern: `server/store.ts` |
| Serien-Termine | `shared/recurrence.ts` (rein) → `server/calendar.ts` (`localEvents`) |
| Kalender-Anbieter (Gmail/Outlook/iCloud) | `shared/providers.ts` (Erkennung, Hilfetexte, Link-Fehler) |
| Zwei-Wege-Sync (Google/Microsoft/iCloud) | `server/sync/*` (Adapter je Anbieter, `service.ts` = lesen/abgleichen, `write.ts` = anlegen/ändern/löschen), `server/routes/{sync,syncEvents}.ts`; Ziel-Auswahl `src/lib/targets.ts`; Doku `docs/SYNC.md` |
| Feiertage/Schulferien | `shared/holidays.ts` (Regeln, Rückfall), `server/holidays.ts` (OpenHolidays + Zwischenspeicher), `settings/HolidaySettings.tsx` |
| Stundenplan | `shared/timetable.ts` (Prüfung, Fächerfarben, A/B-Wochen `weekLetter`/`cellsFor`), `server/routes/timetables.ts`, `src/components/school/*`, `src/styles/school.css` |
| Erinnerungen (Push) | `shared/reminders.ts` (rein: fällig?, Text, erlaubte Push-Dienste), `shared/weekPreview.ts` (sonntags, Uhrzeit je Login), `server/push/{crypto,service}.ts`, `server/routes/push.ts`, `public/push-sw.js` (Service Worker), `src/lib/push.ts`, `settings/ReminderSettings.tsx` |
| Fotos | `shared/image.ts`, `server/routes/photos.ts`, `src/lib/photo.ts`, `settings/PhotoPicker.tsx` |
| Karte im Termin | `shared/geo.ts` (rein: Ort prüfen, Kacheln), `server/geo.ts` (Nominatim + Kacheln, Bremse 1/s, Zwischenspeicher `geoCache`), `server/routes/geo.ts`, `event/EventMap.tsx` |
| Feed-Abruf / SSRF | `server/net.ts`; Parsen + Cache: `server/calendar.ts`; Demo: `server/demo.ts` |
| Login, Sitzungen, Bremse | `server/auth.ts`, `server/passwords.ts`, `server/throttle.ts`; Eltern-PIN `shared/pin.ts`, `server/{elevation.ts,routes/pin.ts}`, App `src/lib/pinGate.ts`, `components/{PinHost,PinDialog}.tsx`, `header/ParentChip.tsx`, `settings/WallSettings.tsx` |
| API | `server/routes/<bereich>.ts` (verkettet: `new Hono<Env>().get(…).post(…)`), alle in `server/routes/index.ts` (`ApiType` = Vertrag); Eingaben per `json({ feld: f.string() … })` / `whole<T>()` aus `server/validate.ts` (+ `server/events.ts` Termin-Prüfung); Client `src/api.ts` (`hono/client`, Typen kommen aus dem Server) |
| Kalender-UI | `src/components/calendar/*` (TimeGrid, MonthGrid, AgendaList; Tag am iPad = „Jetzt & gleich“ `DayNow` + `NowCards`), Logik `src/lib/{date,layout,nowNext}.ts` |
| Termin-Formular | `src/lib/eventForm.ts` (rein) + `src/components/event/*` (EventEditor: oben Was/Für wen/Wann, Rest in EventMore) |
| Rückgängig (überall gleich) | `src/lib/undo.ts` (rein) + `src/useUndo.ts`; gelöschte Einträge blenden `useEvents`/`useTodos` aus |
| Doppel-Tipp-Schutz | `src/lib/taps.ts` (rein) + `useTapGuard` (`src/hooks/taps.ts`): Vorschläge, Einlösen, Karten in „Mein Tag“ – nicht über `isPending` (greift zu spät) |
| Überschneidungen, Ziehen, Wischen | `shared/conflicts.ts`, `src/lib/drag.ts` (rein); `calendar/{TimeBlock,useEventDrag,useMoveEvent,useSwipe}`; Sammelkarte ab 3 gleichzeitig `src/lib/crowd.ts` + `calendar/CrowdBlock.tsx`; Zeile wischen = löschen `src/lib/swipeRow.ts` + `todos/useSwipeRow.ts` |
| Ortszeit (Zeitzone, Sommerzeit) | `shared/zone.ts` |
| Aufgaben/Listen | `src/components/todos/*` (TodoModal = anlegen/bearbeiten); Erinnerungen `shared/todoReminders.ts`; „Mein Tag“ `shared/kidday.ts` + `todos/KidDay.tsx` (öffnen: `todos/KidDayHost.tsx`, Leiste `todos/KidDayButton.tsx`) (Sterne: `todoLog`, gesamt `starTotals`); Vorlagen `shared/choreTemplates.ts` + `todos/TemplatePicker.tsx`; Stufen `shared/ranks.ts` + `todos/KidRank.tsx` |
| Urlaubsansicht | `shared/vacation.ts` (rein: Tagesplan, Brückentage, Schulferien mit/ohne Urlaub, `vacationUsed` je Elternteil; Anspruch `Member.vacationDays`), `src/components/vacation/*`, `src/styles/vacation.css`; Urlaub am Termin: `LocalEvent.vacation` |
| Belohnungen, Wichtige Nummern | `shared/{rewards,contacts}.ts` (rein), `server/routes/{rewards,contacts}.ts`, Client `src/apiFamily.ts` + `src/hooks/family.ts`; App `todos/RewardShop.tsx`, `settings/RewardsSettings.tsx`, `contacts/{ContactsView,ContactForm}.tsx` (Eltern pflegen direkt dort; Symbol automatisch `contactIcon`), `src/styles/family.css` |
| Letzter Stand bei Ausfall | `src/lib/snapshot.ts` (rein: was gemerkt wird – nie Logins/Kalender-Links), `src/lib/offline.ts` (merken/zurücklegen, beim Abmelden löschen), `src/lib/eventCache.ts` (Termine aus geladenen Zeiträumen), `src/lib/contact.ts` (zuletzt erreicht), `useEventsReserve` (2 Monate Vorrat), `components/OfflineBar.tsx` |
| Sanfte Übergänge im Kalender | `src/lib/calMotion.ts` (rein) + `calendar/index.tsx`; CSS `cal-*` in `src/styles/calendar.css` (aus bei „Bewegung reduzieren“) |
| Ruhemodus nachts, Probleme-Hinweis | `src/lib/quiet.ts` + `components/QuietScreen.tsx`; `shared/problems.ts` + `settings/ProblemBanner.tsx`; Mac schlief/schläft ein: `shared/sleep.ts`, `server/macSleep.ts`, Pause in `server/push/service.ts` |
| Absturzschutz, Tagwechsel | `components/ErrorBoundary.tsx` (je Bereich in `components/MainBody.tsx`) + `src/lib/crash.ts` → `POST /client-error` (`server/routes/diag.ts`, `server/clientErrors.ts`); Mitternacht `src/lib/dayChange.ts` + `useDayChange` (`src/appHooks.ts`); neue Version nach Server-Neustart und stündlich, Neuladen in Ruhepause `src/lib/swUpdate.ts` (+ `src/main.tsx`, `hooks/live.ts`); Zwischenspeicher-Regeln `server/cacheHeaders.ts` |
| Wand-iPad einrichten | `src/lib/kiosk.ts` (Schritte) + `components/KioskGuide.tsx` (erster Start am Wand-iPad; Einstellungen → Kinder) |
| Laden bei Bedarf | `src/components/lazy.tsx` (Einstellungen, Stundenplan, Essen, Urlaub, Nummern, „Mein Tag“, Suche, Ersteinrichtung); Größengrenze Startpaket in `scripts/check.sh` |
| Kopfzeile | `src/components/header/*` |
| Einstellungen | `src/components/settings/*` – je Reiter eine Datei: General (+ Funktionen), Display (für alle Geräte + nur dieses Gerät), Chores, Kids (Mein Tag, Rewards, Wall, School), Family (Personen + Online-Kalender), Calendar (+ Feiertage), Account; „Erweitert“ (Admin): Verwaltung = Users + Data; Aufbau `settings/index.tsx` |
| Styles | `src/styles/{theme,components,calendar,layout,school,vacation,family}.css` |
| Sicherung, Update | `server/backup.ts` (täglich lokal), `server/offsite.ts` (zweiter Ort, verschlüsselt, mit Fotos über `server/bundle.ts`), `server/restore.ts` + `restore-cli.ts` (`npm run restore`, Probelauf `--probe`); Speichern mit Wiederholung + Hinweis `saveStatus` in `server/store.ts`, `scripts/update.sh` (mit Rückweg, Test `scripts/update.test.ts`), `scripts/rotate-log.sh` |
| Name/Version/Repo | `shared/app.ts` + `package.json`; Git-Stand `server/git.ts` (Anzeige `settings/VersionInfo.tsx`, `/api/health`) |

Details nur bei Bedarf: `docs/ARCHITECTURE.md`, `docs/GUIDELINES.md`, `docs/API.md`, `docs/TESTING.md`, `docs/SETUP-macOS.md`, `docs/SYNC.md`, `docs/BACKLOG.md` (verschobene Ideen – Neues dort eintragen, wenn der Nutzer „Backlog“ sagt).

## Arbeitsablauf
1. Aufgabe ≥ 3 Schritte ⇒ Aufgabenliste. Nur Dateien aus der Karte lesen, die die Aufgabe braucht.
2. Umsetzen ⇒ Unit-Test (+ Gegenprobe) ⇒ bei UI: Screenshot iPad/iPhone ansehen + e2e-Test.
3. `npm run check` grün (bei UI-Änderung zusätzlich `npm run e2e` lokal grün) ⇒ Commit (Präfix, Attribution) ⇒ `git push`.
   **Gewollt geänderte Optik (Bildvergleich):** nicht direkt auf `main`, sondern auf Zweig `claude/<thema>` pushen ⇒ dort „Referenzbilder“ starten (`gh api -X POST repos/dazzah87/kompass/actions/workflows/bilder.yml/dispatches -f ref=<zweig>`; legt die `*-ci.png` ab und startet danach selbst „Check“) ⇒ Check grün ⇒ `main` per Vorspulen nachziehen (`git push origin <zweig>:main` – lehnt ab, wenn kein reines Vorspulen; Zweig danach löschen). So ist `main` immer grün. Details: `docs/TESTING.md` → Bildvergleich.
4. Bericht: was geändert, *geprüft / nicht prüfbar / offen*, ggf. Update-Befehl.

## Plugins (vom Nutzer installiert – passend einsetzen, im Bericht nennen)
- **Server-Änderung** (Speichern, Sicherung, Login/PIN, Routen): vor dem Commit Agent `backend-design:security-reviewer` auf den Diff; bei Sicherung/Speichern/Abruf zusätzlich `backend-design:incident-thinker`. `DB_VERSION`++ ⇒ Skill `backend-design:migration-safety`.
- **UI-Änderung**: Screenshots mit `design:design-critique` ansehen; Farben, Schrift, Tippflächen mit `design:accessibility-review`; CSS-Werte mit `design:design-system` (Skala statt fester Zahlen). Neue Gestaltung: `frontend-design`.
- **Größere Funktion**: `feature-dev` (Plan + `feature-dev:code-reviewer`); Gesamt-Review: `code-review` bzw. `engineering` (tech-debt, testing-strategy). CLAUDE.md pflegen: `claude-md-management`.
- Befunde der Plugins sind Hinweise: erst im Code prüfen (Selbstkontrolle 1), dann umsetzen oder begründet verwerfen.

## Produkt-Konventionen (vom Nutzer festgelegt)
- Leiste: **Kalender oben** (Startansicht), dann Stundenplan, Aufgaben, Listen; „Essen“ nur bei aktivem Essensplaner, „Urlaub“ nur bei eingeschalteter Urlaubsansicht, „Nummern“ nur bei eingeschalteten Wichtigen Nummern (beides Einstellungen → Allgemein → Funktionen, anfangs aus); am iPhone höchstens vier Bereiche unten (Stundenplan heißt dort „Schule“), der Rest unter „Mehr“ (`src/components/nav.ts`); am Wand-iPad zusätzlich „Mein Tag“ (mehrere Kinder ⇒ Gesichter zur Wahl). Logo = Startansicht.
- Listen: To-Do; **Einkauf mit eigenem Schalter** (Einstellungen → Allgemein, unabhängig vom Essensplaner). Stundenplan **nur für Kinder** (nicht für Personen mit Eltern-Login oder ab 18).
- Einstellungs-Reiter: **genau ein Wort**, alphabetisch, **so wenige wie möglich** (Allgemein, Anzeige, Aufgaben, Familie, Kalender, Kinder, Konto; mit „Erweitert“ zusätzlich Verwaltung = Logins + Daten). Allgemein: Funktionen an/aus (Einkauf, Essen, Nummern, Urlaub, Wetter; Wetter-Ort nur, wenn an). Kinder: „Mein Tag“ (Unteroptionen nur, wenn an), Belohnungen, Wand-iPad/Eltern-PIN, Stundenpläne. Online-Kalender verbinden unter Familie (je Person); Kalender-Anzeige und Feiertage unter Kalender. Wichtige Nummern pflegen Eltern **direkt unter „Nummern“** (Antippen = ändern/löschen), kein eigener Reiter. Geöffnet wird zuerst „Allgemein“, danach der zuletzt benutzte Reiter (je Gerät, alte Reiter werden umgelenkt); „Erweitert“ ist anfangs aus.
- Woche Mo–So ist Standard; zusätzlich Tag, 2 Wochen und Monat (Tippen auf einen Tag im Monat öffnet den Tag). Termine kompakt (Zeit klein, Titel ≤ 2 Zeilen, „+N“); mehrtägige Ganztags-Termine als durchgehender Balken. Schulferien mehrerer Länder: ein Eintrag je Abschnitt, Länder-Kürzel nur, wenn nicht alle gewählten Länder frei haben.
- Online-Kalender ändern nur Eltern; Wand-Display (Kinder) darf ohne PIN nur abhaken, „Mein Tag“ und Belohnungen einlösen. **Eltern-PIN** (Einstellungen → Kinder, nur am Eltern-Gerät festzulegen): Löschen, Ändern, Anlegen und Einstellungen am Wand-iPad nur nach PIN ⇒ 2 Min. Eltern-Modus (`server/elevation.ts`, Wächter `wallPin`/`wallCreate` in `routes/util.ts`; App fragt zentral über `src/lib/pinGate.ts`). Schalter `wall.kidsCreate` erlaubt Kindern das Anlegen (für später, wenn sie lesen). Keine Termine ziehen am Wand-iPad.
- Aufgaben „an Schultagen“: Mo–Fr ohne Feiertage/Schulferien (`isSchoolDay` in `shared/todos.ts`; Server `isFreeDay`, App über Ferien-Einträge im Kalender).
- Sterne: am Wand-iPad selbst angelegte Aufgaben erst ab dem nächsten Tag; Aufgaben „für alle“ in „Mein Tag“ geben dem Kind den Stern. Stufen reichen über gut ein Jahr, danach endlos. **Belohnungen** (Reiter Kinder, anfangs aus): Eltern legen fest, Kinder lösen in „Mein Tag“ ein (verbraucht nur Sterne zum Einlösen, nie die Stufe); Wand-iPad nimmt nur in den ersten 10 Min. zurück.
- „Mein Tag“ ist der Bereich der Kinder (keine eigene Kinder-App): „Vorlesen“ (eingebaute Sprachausgabe, lokal), Countdown für Vorfreude (`shared/countdown.ts`, `todos/KidCountdown.tsx`; Urlaub, Geburtstage, Ferienbeginn und Termine mit Schalter „Vorfreude“ (`LocalEvent.countdown`), „übermorgen“, „noch N-mal schlafen“, Schalter `todos.countdown`, anfangs an).
- Stundenplan mit A/B-Wochen (im Wechsel, „Diese Woche ist A/B“ legt die Startwoche fest). Urlaubstage je Elternteil (= Person mit eigenem Login) in der Urlaubsansicht.
- Wichtige Nummern: mit Sprechzeiten und Adresse (mehrzeilig), **kein Anruf-Knopf**; Symbol automatisch aus dem Namen (Polizei 🚓, Feuerwehr 🚒, Rettungsdienst 🚑 …) oder selbst gewählt.
- Design „Kompass“ (Petrol, Kartenpapier, Rot nur für Heute/Jetzt) – nicht an Daely angelehnt, Name „Daely“ nie verwenden.
- **Datenschutz:** Familiendaten verlassen den Rechner nie ungefragt. Alles, was nach draußen geht, ist in README → „Datenschutz“ aufgeführt und abschaltbar; Neues, das Daten nach draußen schickt, ist **standardmäßig aus** und kommt in diese Liste.
- Repository vorerst **privat**, alles so vorbereiten, dass es später öffentlich werden kann (Checkliste in `docs/BACKLOG.md`).

## Regeln
1. Typen zuerst in `shared/`; reine Logik dort oder in `src/lib/` – **mit Test** daneben (`*.test.ts`).
2. Server prüft jede Eingabe (Form per `json(…)`/`query(…)` aus `server/validate.ts`, fachlich in der Route) und Rolle (`manage`/`adminOnly` in `routes/util.ts`); jede Änderung ruft `save('<topic>')` (Live-Sync). Neue Route: in der Kette der Bereichsdatei – dann kennt die App sie automatisch.
3. Geheimnisse (Feed-URLs, Hashes, Tokens) nie in Antworten.
4. Datenmodell geändert ⇒ `DB_VERSION`++, Schritt in `STEPS` (`server/migrations.ts`), Test in `server/store.test.ts`.
5. Dateien < ~150 Zeilen, Komponenten dünn. Keine neuen Abhängigkeiten ohne Grund (lightweight).
6. Touch-first (≥ 44 px), Ziel iPad-Safari. Löschen immer mit „Rückgängig“ statt Rückfrage.
7. Open Source: keine echten Namen/Adressen/Links – Beispiele „Nutzer 1“, „nutzer1“.
8. Fertig = `npm run check` grün. Commits: `feat:`/`fix:`/`refactor:`/`test:`/`docs:`/`build:` (Abhängigkeiten, CI).

## Selbstkontrolle (gegen Halluzinationen) – Pflicht
1. **Erst lesen, dann behaupten**: Datei/Funktion vor dem Ändern oder Zitieren öffnen; nie Pfade, Props, Felder oder Endpunkte aus dem Gedächtnis.
2. **Fremde APIs** (Bibliotheken, Google/Microsoft/Apple): nur nutzen, was `tsc` bestätigt oder eine aktuelle offizielle Quelle (mit Link) belegt. Unsicher ⇒ sagen, nicht raten.
3. **Jede Änderung beweisen**: Logik ⇒ Test, der vorher fehlschlägt bzw. die Lücke zeigt (Gegenprobe: Fix entfernen ⇒ Test rot); UI ⇒ Screenshot ansehen (iPad 1180×820 und iPhone 390×844) und Wichtiges als Test in der passenden `e2e/<bereich>.spec.ts`; Bugfix ⇒ Ursache benennen.
4. **Nichts als erledigt melden, was nicht gelaufen ist**: Ausgaben von Tests/Check wirklich lesen; Zahlen (Tests, Dateien) nur aus echter Ausgabe.
5. **Abschlussbericht trennt**: *geprüft* (wie) · *nicht prüfbar* (z. B. echte Google-Konten, Netz in der Sandbox) · *offen*. Fehlendes in Screenshots erklären (z. B. kein Netz ⇒ kein Wetter), nicht übergehen.
6. **Doku = Code**: `server/docs.test.ts` prüft, dass Pfade ab `src/`, `server/`, `shared/`, `docs/`, `scripts/` in CLAUDE.md/README/CONTRIBUTING/SECURITY/docs existieren, genannte `npm run …` in `package.json` stehen, jede Route (Anfang) in `docs/API.md` steht, deren Tabelle am Stück ist und `.env.example` zum Code passt. Kurzpfade (`settings/…`) prüft er nicht. Rot ⇒ Doku oder Code korrigieren, Test nie abschwächen.

## Stolperstellen
- Sandbox ohne Internet zu Google/Microsoft/Apple/OpenHolidays/Open-Meteo: dort mit simulierten Antworten testen und im Bericht als *nicht prüfbar* nennen.
- e2e erzwingen die breite Schrift „DejaVu Sans“ (GitHub hat keine Apple-Schriften) – Layout muss auch damit passen; Texte in Leisten/Knöpfen dürfen schrumpfen (`…`), nie überlaufen.
- e2e lokal mit vorinstalliertem Chromium: `E2E_CHROMIUM=<pfad> npx playwright test`. Testserver (Port 8790) startet `e2e/setup.ts` selbst.
- e2e mit `page.route`: Umleitungen laufen evtl. nach Testende weiter – der Helfer in `e2e/helpers.ts` räumt sie auf (`unrouteAll`), nicht selbst wegnehmen.
- Nie `npm run check | grep … && git commit` – die Pipe verschluckt den Fehlercode. Erst `npm run check > log; status=$?`, nur bei 0 committen.
- Server läuft mit Nodes eingebautem TypeScript (ab 22.18, kein tsx): relative Imports **mit `.ts`-Endung**, nur „löschbare“ Syntax (`erasableSyntaxOnly`: keine `enum`, keine `constructor(public x)`), Typ-Importe mit `import type`.
- Commits als `dazzah87 <dazzah87@users.noreply.github.com>`; `data/`, `.env`, `e2e/.auth` nie committen.
