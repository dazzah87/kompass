# Kompass – Arbeitsanweisung für Claude

Familien-Dashboard (iPad-Wanddisplay + iPhones), MIT. Node 26 LTS (mind. 22.18). TypeScript: React-PWA (`src/`), Node/Hono-Server (`server/`), gemeinsame Typen/Logik (`shared/`). Daten in `data/db.json` (Kalender-Zugangsdaten darin verschlüsselt mit `data/secret.key`, `server/secretBox.ts`) – echte Familiendaten, für Claude gesperrt (`.claude/settings.json`).
Betrieb beim Nutzer: **Linux-Server** (Debian 12, Seedbox) unter `/opt/kompass`, systemd-Dienst, nur über Tailscale (https) – `docs/SETUP-Linux.md`. Der **Mac** (`~/Developer/Kompass`, zsh, Homebrew) dient nur zum Testen (`DATA_DIR=./data-test npm run dev`); sein launchd-Dienst ist aus und bleibt als Rückfall. Befehle nur für macOS/Unix. UI-Texte und Doku **Deutsch**, Code-Bezeichner Englisch. Antworten: Deutsch, knapp, ohne Fachjargon.
**Phase bis Beta** (Entscheidung des Nutzers, 14.12.2026): Kompass ist ein Experimentierfeld, bis der Nutzer es „Beta“ nennt – Funktionen und Design dürfen kommen und wieder gehen. Danach Neustart mit **V0.1 in einem neuen GitHub-Repository**, von Anfang an sauber und sicher aufgebaut. Bis dahin **keine Mühe in Release-Tags, Versionsnummern oder Datenstand-Pflege** über das Nötige hinaus (Rückweg-Schutz bleibt).
**Produktregeln** (Leiste, Einstellungen, Kalender, Aufgaben, Wand-iPad, Datenschutz): `docs/PRODUKT.md` (Übersicht + was überall gilt, je Bereich `docs/produkt/*.md`) – vor Änderungen den passenden Teil lesen. **Optik:** Grundsätze und Ablauf in `DESIGN.md`.

## Befehle
- `npm run check` – **Pflicht vor Abschluss**: tsc (App + Server ohne DOM, `tsconfig.server.json`) → Formatierung geänderter Dateien (`npm run format`) → eslint (0 Warnungen) → vitest mit Schwellen → build → Startpaket-Größe (sonst über `lazy.tsx` auslagern) → smoke-test
- `npx vitest run <datei>` – gezielt testen
- `npm run e2e` – Browser-Tests (`e2e/<bereich>.spec.ts`, Hilfen `e2e/helpers.ts`, iPad/iPhone), auch in GitHub Actions; wichtige Tests mit `{ tag: '@safari' }` laufen dort zusätzlich mit Safaris Technik (`npm run e2e:safari`)
- `npm run dev` – Server :8787 + Vite :5173 · `npm run icons` – App-Icons aus `public/icon.svg`
- Update beim Nutzer (am Ende nennen, wenn Server-/UI-Code geändert): auf dem Server `kompass-update` (führt `cd /opt/kompass && npm run update` als root aus, `scripts/update.sh`)

## Karte (nur lesen, was die Aufgabe braucht)
| Thema | Dateien |
|---|---|
| Typen, Datenmodell | `shared/types.ts` (+ `shared/*-types.ts`, Termine `shared/event-types.ts`), `shared/settings.ts` (+ `shared/settings-types.ts`); `server/schema.ts` (`DB_VERSION`), `server/migrations.ts` (`STEPS`, `assertNotNewer`, 1–20 in `server/migrationsLegacy.ts`), `server/store.ts`, `server/people.ts` (Kind ja/nein: nur `isKid`/`kidIds`) |
| Termine, Serien, Feeds | `shared/recurrence.ts` → `server/calendar.ts` (Parsen `server/ical.ts`; Status/letzter Stand aller Quellen `server/sourceStatus.ts`); Abruf/SSRF `server/net.ts`; Anbieter `shared/providers.ts`; Demo `server/demo.ts` |
| Zwei-Wege-Sync | `server/sync/*` (`service.ts` lesen, `auth.ts` Token, `toEvent.ts` Umwandlung, `write.ts` schreiben, `backoff.ts` Pause bei Drosselung, `ics.ts`/`icsZone.ts` iCal), Zugangsdaten verschlüsselt `server/secretBox.ts`, `server/routes/{sync,syncEvents}.ts`, `src/lib/targets.ts`, `docs/SYNC.md` |
| Feiertage, Ferien | `shared/holidays.ts`, `server/holidays.ts` (Abruf `server/openHolidays.ts`) |
| Stundenplan | `shared/timetable.ts`, `server/routes/timetables.ts`, `src/components/school/*` |
| Erinnerungen (Push) | `shared/{reminders,weekPreview,todoReminders}.ts`, `server/push/*` (`send.ts` Versand, `service.ts` Prüfrunde), `public/push-sw.js`, `src/lib/push.ts` |
| Fotos, Karte im Termin | `shared/{image,geo}.ts`, `server/{geo.ts,routes/photos.ts}`, `src/lib/photo.ts` |
| Login, PIN, Bremse | `server/{auth,passwords,kdf,credentials,throttle,clientIp,elevation}.ts`, Eltern-PIN `server/parentPin.ts`, `shared/pin.ts`, `src/lib/pinGate.ts`, Wächter in `server/routes/util.ts` |
| API | `server/routes/<bereich>.ts` (verkettet), Sammlung `server/routes/index.ts` (`ApiType`), Prüfung `server/validate.ts` (+ `server/events.ts`); Client `src/api.ts`, `src/apiFamily.ts`, Abfrage-Schlüssel + Live-Sync `src/lib/queryKeys.ts` (Anschluss: Fehler, Zeitlimit, PIN `src/apiClient.ts`) |
| Kalender-UI | `src/components/calendar/*`, `src/lib/{date,layout,nowNext,drag,crowd,calMotion}.ts`, `shared/conflicts.ts` |
| Termin-Formular | `src/lib/eventForm.ts` + `src/components/event/*` |
| Aufgaben, „Mein Tag“, Sterne | `src/components/todos/*`, `shared/{todos,kidday,routines,ranks,choreTemplates,countdown,rewards}.ts`, Sterne-Konto `server/stars.ts` (einziger Schreiber der Sterne-Felder) + `server/routes/stars.ts`, Pflege `server/todoMaintenance.ts` |
| Einkaufsliste ⇄ Cookidoo | `shared/cookidoo.ts` (Abgleich, rein), `server/cookidoo/*` (`login.ts` Anmeldung, `api.ts` Liste, `service.ts` Runden, `seal.ts` verschlüsselt), `server/routes/cookidoo.ts`, `src/components/settings/CookidooSettings.tsx` |
| Bereich „HomeKit“ (Player: Radio, Plex, AirPlay) | `shared/home.ts` (Sender, `parseOnAir`), Plex `shared/{plex,plexParse}.ts` + `server/plex/*` (`client.ts` Abruf, `library.ts` Listen/Cover, `stream.ts` Musik, `seal.ts`) + `server/routes/plex.ts`, Player `src/lib/radio.ts`, Logos `server/home/logos.ts`, „Läuft gerade“ `server/home/{icy,onAir}.ts`, `server/routes/home.ts`, `src/components/home/*`, `src/lib/{radio,logoFill}.ts`, `docs/HOME.md` |
| Urlaub, Nummern | `shared/{vacation,contacts}.ts`, `src/components/{vacation,contacts}/*` |
| Rückgängig, Doppel-Tipp | `src/lib/undo.ts` + `src/useUndo.ts`; `src/lib/taps.ts` + `src/hooks/taps.ts` (nicht über `isPending`) |
| Ortszeit | `shared/zone.ts`; Server rechnet überall in `TZ` (`server/config.ts`) |
| Offline, Updates, Absturz | `src/lib/{snapshot,offline,eventCache,swUpdate,crash,dayChange}.ts`, `server/{clientErrors,cacheHeaders}.ts` |
| Ruhemodus, Hinweise, Wand-iPad | `src/lib/{quiet,kiosk,clock}.ts`, `shared/{problems,sleep,health}.ts` (Regeln der Hinweise), fertige Liste `server/problems.ts` (`GET /problems`, `useProblems` in `src/hooks/queries.ts`), Grund der Störung `server/errorKind.ts`, `server/macSleep.ts` |
| Laden bei Bedarf | `src/components/lazy.tsx`; Größengrenze in `scripts/check.sh` |
| Grundbausteine | `src/components/ui.tsx` (Modal, Field, …), `src/components/overlays.tsx` (Popover, Toast, Warnhinweis); Adresse/Ansicht `src/hooks/route.ts`, Design anwenden `src/hooks/theme.ts` (+ `public/theme-boot.js` vor dem Laden); Weiterscroll-Hinweis `src/lib/scrollHint.ts` + `src/lib/scrollHintWatch.ts` (Liste der Scrollflächen) |
| Einstellungen, Kopfzeile, Leiste | `src/components/settings/*` (je Reiter eine Datei, Aufbau `index.tsx`), `src/components/header/*`, `src/components/nav.ts` |
| Styles | `src/styles/*.css`; Design-Werte (`--space-*`, `--radius-*`, `--fs-*`, `--fw-*`) in `src/styles/theme.css`, Tippflächen/Fokus in `src/styles/touch.css`, Hilfsklassen `u-*` statt Inline-Styles in `src/styles/utils.css` |
| Dienst (macOS/Linux) | `scripts/service.sh` → `scripts/{install-macos-service,install-linux-service}.sh`, `docs/SETUP-Linux.md` |
| Sicherung, Wiederherstellen | `server/{backup,offsite,offsiteCrypto,bundle,restore,restore-cli,cliGuard,secretBox}.ts`, `scripts/update.sh` (+ `scripts/update.test.ts`) |
| Name, Version | `shared/app.ts` + `package.json`, `server/git.ts` |

Mehr nur bei Bedarf: `docs/ENTSCHEIDUNGEN.md` (warum etwas so ist – neue Grundsatz-Entscheidungen dort eintragen), `docs/ARCHITECTURE.md`, `docs/GUIDELINES.md`, `docs/API.md`, `docs/TESTING.md`, `docs/SETUP-macOS.md`, `docs/BACKLOG.md` (verschobene Ideen – Neues dort eintragen, wenn der Nutzer „Backlog“ sagt).

## Arbeitsablauf
1. Aufgabe ≥ 3 Schritte ⇒ Aufgabenliste.
2. Umsetzen ⇒ Unit-Test (+ Gegenprobe) ⇒ bei UI: e2e-Test; Screenshot nur bei **gewollt geänderter Optik** – iPad 1180×820 (iPhone 390×844 nur, wenn das Layout dort anders ist), dunkel nur, wenn Farben geändert. Varianten zum Auswählen: höchstens zwei, ein Bild je Variante.
3. `npm run check` grün (bei UI zusätzlich `npm run e2e`) ⇒ Commit ⇒ `git push`.
   **Gewollt geänderte Optik:** nie direkt auf `main`. Zweig `claude/<thema>` pushen ⇒ PR öffnen ⇒ alle neun Prüfungen grün (auch `e2e (1)`–`(4)` und `e2e (Safari 1)`/`(2)`, laufen nur im PR und auf `main`) ⇒ über den PR übernehmen (`gh api -X PUT repos/dazzah87/kompass/pulls/<nr>/merge -f merge_method=squash`, GitHub führt mit dem neuesten `main` zusammen – kein Neu-Angleichen nötig), Zweig löschen. Kein Bildvergleich nötig (freiwillig, nicht in den Prüfungen). Details: `docs/TESTING.md`.
   **Dependabot-PRs:** Minor/Patch grün ⇒ ohne Rückfrage übernehmen; Major erst lesen (Änderungshinweise, betroffener Code), dann übernehmen oder begründet schließen (`docs/TESTING.md`).
4. Bericht: was geändert · *geprüft* (wie) · *nicht prüfbar* · *offen* · ggf. Update-Befehl.

## Sparsam arbeiten (Tokens)
- Nur lesen, was die Aufgabe braucht: Datei gezielt (Zeilenbereich, `grep`), nicht ganz; `CHANGELOG.md` nur oben (`head -40`), Einträge unter „Unveröffentlicht“.
- Plugins, Skills und Review-Agenten gezielt: nur, wenn sie für diese Änderung einen Mehrwert bringen (z. B. Sicherheits-Review bei Login-Code, Design-Kritik bei neuer Ansicht), nicht routinemäßig bei jedem Schritt.
- Bilder kosten viel: nur ansehen, was zur Entscheidung nötig ist; nicht dieselbe Ansicht mehrfach.
- Ausgaben kürzen: `npm run check > log; status=$?` und nur bei Fehler `tail` lesen.

## Plugins (einsetzen, wo sie Mehrwert bringen, im Bericht nennen)
- **Server** (Speichern, Sicherung, Login/PIN, Routen): `backend-design:security-reviewer` auf den Diff; bei Sicherung/Speichern/Abruf auch `backend-design:incident-thinker`; `DB_VERSION`++ ⇒ `backend-design:migration-safety`.
- **UI**: bei neuer oder umgebauter Ansicht `design:design-critique` bzw. `/impeccable` (Projekt-Skill `.claude/skills/impeccable/`, Apache-2.0, mit `LICENSE`/`NOTICE.md`; Modus „Operate“, `docs/PRODUKT.md` geht vor; Design-Hook bewusst nicht eingerichtet), bei Farben/Schrift/Tippflächen `design:accessibility-review`. `ui-ux-pro-max` (`.claude/skills/ui-ux-pro-max/`, MIT) nur als Nachschlagewerk einzelner UX-Regeln (`--domain ux`, `--stack react`), nie für Stile/Paletten. Vor neuem HTML/CSS/Browser-JS `modern-web-guidance` fragen – Ziel: Safari ab iPadOS 16, Neueres nur abgefangen (`docs/PRODUKT.md`).
- **Größeres**: `feature-dev` + `feature-dev:code-reviewer`; PRs mit Server-Änderung: `pr-review-toolkit:silent-failure-hunter` bei `try`/`catch` und Rückfallwerten. Nur auf Wunsch: `/improve-codebase-architecture` (Vokabular `codebase-design`), `wizard` für Schritte, die nur der Nutzer erledigen kann (Projekt-Skills aus mattpocock/skills, MIT), `product-management` für Specs/Roadmap (Ergebnis nach `docs/BACKLOG.md` bzw. `docs/PRODUKT.md`).
- **Sicherheit**: `/claude-security` vor Releases und nach größeren Server-Änderungen; Bedrohungsmodell nur per `/claude-security:threat-model` (vom Nutzer getippt). Berichte `CLAUDE-SECURITY-*/` nie committen.
- **Browser**: Playwright-MCP (`browser_*`) für schnelles Ansehen in der laufenden App (`npm run dev`); dauerhafte Prüfungen bleiben e2e-Tests in `e2e/`.
- **Code-Navigation**: `typescript-lsp` vor grep, wenn Symbole quer durch `src/`/`server/`/`shared/` gesucht werden; braucht `typescript-language-server` im PATH.
- Befunde sind Hinweise: erst im Code prüfen, dann umsetzen oder begründet verwerfen.

## Regeln
1. Typen zuerst in `shared/`; reine Logik dort oder in `src/lib/` – **mit Test** daneben (`*.test.ts`).
2. Server prüft jede Eingabe (`json(…)`/`query(…)` aus `server/validate.ts`) und Rolle (`manage`/`adminOnly`); jede Änderung ruft `save('<topic>')` (Live-Sync).
3. Geheimnisse (Feed-URLs, Hashes, Tokens) nie in Antworten.
4. Datenmodell geändert ⇒ `DB_VERSION`++, Schritt in `STEPS`, Test in `server/store.test.ts`.
5. Dateien < ~150 Zeilen (formatiert < ~200; Formatierung schrittweise, `npm run format` für geänderte Dateien), Komponenten dünn, keine neuen Abhängigkeiten ohne Grund.
6. Touch-first (≥ 44 px), Ziel iPad-Safari. Löschen mit „Rückgängig“ statt Rückfrage.
7. Keine echten Namen/Adressen/Links – Beispiele „Nutzer 1“, „nutzer1“.
8. Commits: `feat:`/`fix:`/`refactor:`/`test:`/`docs:`/`build:`.

## Selbstkontrolle – Pflicht
1. **Erst lesen, dann behaupten**: Pfade, Props, Felder, Endpunkte nie aus dem Gedächtnis.
2. **Fremde APIs** nur, was `tsc` oder eine aktuelle offizielle Quelle (Link) belegt. Unsicher ⇒ sagen.
3. **Jede Änderung beweisen**: Logik ⇒ Test, der ohne Fix rot ist; UI ⇒ Screenshot + e2e; Bugfix ⇒ Ursache benennen.
4. **Nur melden, was gelaufen ist**; Zahlen nur aus echter Ausgabe.
5. **Doku = Code**: `server/docs.test.ts` prüft Pfade, `npm run …`-Befehle, Routen in `docs/API.md` und `.env.example`. Rot ⇒ Doku oder Code korrigieren, Test nie abschwächen.

## Stolperstellen
- Sandbox ohne Netz zu Google/Microsoft/Apple/OpenHolidays/Open-Meteo: simuliert testen, als *nicht prüfbar* nennen.
- e2e nutzen „DejaVu Sans“ (breiter als Apple-Schriften): Texte in Leisten/Knöpfen kürzen (`…`), nie überlaufen. Lokal: `E2E_CHROMIUM=<pfad> npx playwright test`; `page.route` aufräumen macht `e2e/helpers.ts`.
- Nie `npm run check | grep … && git commit` (Pipe verschluckt den Fehlercode): erst `npm run check > log; status=$?`.
- Server läuft mit Nodes eingebautem TypeScript: relative Imports **mit `.ts`**, keine `enum`/Parameter-Properties, `import type` für Typen.
- Commits als `dazzah87 <dazzah87@users.noreply.github.com>`; `data/`, `.env`, `e2e/.auth` nie committen.
