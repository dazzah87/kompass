# Kompass – Arbeitsanweisung für Claude

Familien-Dashboard (iPad-Wanddisplay + iPhones), MIT. Node 26 LTS (mind. 22.18). TypeScript: React-PWA (`src/`), Node/Hono-Server (`server/`), gemeinsame Typen/Logik (`shared/`). Daten in `data/db.json` (Kalender-Zugangsdaten darin verschlüsselt mit `data/secret.key`, `server/secretBox.ts`) – echte Familiendaten, für Claude gesperrt (`.claude/settings.json`).
Betrieb beim Nutzer: **Linux-Server** (Debian 12, Seedbox) unter `/opt/kompass`, systemd-Dienst, nur über Tailscale (https) – `docs/SETUP-Linux.md`. Der **Mac** (`~/Developer/Kompass`, zsh, Homebrew) dient nur zum Testen (`DATA_DIR=./data-test npm run dev`); sein launchd-Dienst ist aus und bleibt als Rückfall. Befehle nur für macOS/Unix. UI-Texte und Doku **Deutsch**, Code-Bezeichner Englisch. Antworten: Deutsch, knapp, ohne Fachjargon.
**Phase bis Beta** (Entscheidung des Nutzers, 14.12.2026): Kompass ist ein Experimentierfeld, bis der Nutzer es „Beta“ nennt – Funktionen und Design dürfen kommen und wieder gehen. Danach Neustart mit **V0.1 in einem neuen GitHub-Repository**, von Anfang an sauber und sicher aufgebaut. Bis dahin **keine Mühe in Release-Tags, Versionsnummern oder Datenstand-Pflege** über das Nötige hinaus (Rückweg-Schutz bleibt).
**Produktregeln** (Leiste, Einstellungen, Kalender, Aufgaben, Wand-iPad, Datenschutz): `docs/PRODUKT.md` (Übersicht + was überall gilt, je Bereich `docs/produkt/*.md`) – vor Änderungen den passenden Teil lesen. **Optik:** Grundsätze und Ablauf in `DESIGN.md`.

## Befehle
- `npm run check` – **Pflicht vor Abschluss**: tsc (App + Server ohne DOM, `tsconfig.server.json`) → Formatierung aller Dateien (`npm run format`) → eslint (0 Warnungen) → vitest mit Schwellen (gesamt und je Datei, `scripts/coverage-floor.ts`) → build → Startpaket-Größe (sonst über `lazy.tsx` auslagern) → smoke-test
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
| „Schule“ (`school`, Stundenplan) | `shared/timetable.ts`, `server/routes/timetables.ts`, `src/components/school/*` |
| Erinnerungen (Push) | `shared/{reminders,weekPreview,todoReminders}.ts`, `server/push/*` (`send.ts` Versand, `service.ts` Prüfrunde), `public/push-sw.js`, `src/lib/push.ts` |
| Fotos, Karte im Termin | `shared/{image,geo}.ts`, `server/{geo.ts,routes/photos.ts}`, `src/lib/photo.ts` |
| Login, PIN, Bremse | `server/{auth,passwords,kdf,credentials,throttle,clientIp,elevation}.ts`, Eltern-PIN `server/parentPin.ts`, `shared/pin.ts`, `src/lib/pinGate.ts`, Wächter in `server/routes/util.ts` |
| API | `server/routes/<bereich>.ts` (verkettet), Sammlung `server/routes/index.ts` (`ApiType`), Prüfung `server/validate.ts` (+ `server/events.ts`); Client `src/api.ts`, `src/apiFamily.ts`, Abfrage-Schlüssel + Live-Sync `src/lib/queryKeys.ts` (Anschluss: Fehler, Zeitlimit, PIN `src/apiClient.ts`) |
| Kalender-UI | `src/components/calendar/*`, `src/lib/{date,layout,nowNext,drag,crowd,calMotion}.ts`, `shared/conflicts.ts` |
| Termin-Formular | `src/lib/eventForm.ts` + `src/components/event/*` |
| Aufgaben, „Mein Tag“, Sterne | `src/components/todos/*`, `shared/{todos,kidday,routines,ranks,choreTemplates,countdown,rewards}.ts`, Sterne-Konto `server/stars.ts` (einziger Schreiber der Sterne-Felder) + `server/routes/stars.ts`, Pflege `server/todoMaintenance.ts` |
| Einkaufsliste ⇄ Cookidoo | `shared/cookidoo.ts` (Abgleich, rein), `server/cookidoo/*` (`login.ts` Anmeldung, `api.ts` Liste, `service.ts` Runden, `seal.ts` verschlüsselt), `server/routes/cookidoo.ts`, `src/components/settings/CookidooSettings.tsx` |
| Bereich „Musik“ (Schlüssel `home`: Radio, Plex, AirPlay) | `shared/home.ts` (Sender, `parseOnAir`), Plex `shared/{plex,plexParse}.ts` + `server/plex/*` (`client.ts` Abruf, `library.ts` Listen/Cover, `stream.ts` Musik, `seal.ts`) + `server/routes/plex.ts`, Player `src/lib/radio.ts`, Logos `server/home/logos.ts`, „Läuft gerade“ `server/home/{icy,onAir}.ts`, `server/routes/home.ts`, `src/components/home/*`, `src/lib/{radio,logoFill}.ts`, `docs/HOME.md` |
| „Kurz gemeldet“ (Mithören beim Nachrichtensender) | Abgleich nach dem Sinn `shared/sense.ts` + `server/home/{sense,newsSense}.ts` + `scripts/sense.py` (Rückfall: Wortabgleich `shared/news.ts`), Stichwörter `shared/heard.ts`, echte Fälle `shared/news-cases.txt` (Protokollzeilen des Nutzers anhängen, Test `shared/news-cases.test.ts`), Server `server/home/{news,newsSources,listen}.ts`, Spracherkennung `scripts/{listen.py,whisper.sh}`, `docs/HOME.md` („Nachschärfen“) |
| „Vorfreude“ (`vacation`), „Lokales“ (`contacts`) | `shared/{vacation,contacts}.ts`, `src/components/{vacation,contacts}/*` |
| Rückgängig, Doppel-Tipp | `src/lib/undo.ts` + `src/useUndo.ts`; `src/lib/taps.ts` + `src/hooks/taps.ts` (nicht über `isPending`) |
| Ortszeit | `shared/zone.ts`; Server rechnet überall in `TZ` (`server/config.ts`) |
| Offline, Updates, Absturz | `src/lib/{snapshot,offline,eventCache,swUpdate,crash,dayChange}.ts`, `server/{clientErrors,cacheHeaders}.ts` |
| Ruhemodus, Hinweise, Wand-iPad | `src/lib/{quiet,kiosk,clock}.ts`, `shared/{problems,sleep,health}.ts` (Regeln der Hinweise), fertige Liste `server/problems.ts` (`GET /problems`, `useProblems` in `src/hooks/queries.ts`), Grund der Störung `server/errorKind.ts`, `server/macSleep.ts` |
| Hintergrundaufgaben, Geheimnisse, Netzfehler | Takt nur über `server/schedule.ts` (`startJob`, Zustand `server/jobs.ts`), was verschlüsselt gespeichert wird nur in `server/sealed.ts`, Netzfehler `server/netError.ts` → `server/errorKind.ts` |
| Laden bei Bedarf | `src/components/lazy.tsx`; Größengrenze in `scripts/check.sh` |
| Grundbausteine | `src/components/ui.tsx` (Modal, Field, …), `src/components/overlays.tsx` (Popover, Toast, Warnhinweis); Adresse/Ansicht `src/hooks/route.ts`, Design anwenden `src/hooks/theme.ts` (+ `public/theme-boot.js` vor dem Laden); Weiterscroll-Hinweis `src/lib/scrollHint.ts` + `src/lib/scrollHintWatch.ts` (Liste der Scrollflächen) |
| Einstellungen, Kopfzeile, Leiste | Namen der Bereiche nur in `src/lib/areas.ts`; `src/components/settings/*` (je Reiter eine Datei, Aufbau `index.tsx`), `src/components/header/*`, `src/components/nav.ts` |
| Styles | `src/styles/*.css`; Design-Werte (`--space-*`, `--radius-*`, `--fs-*`, `--fw-*`) in `src/styles/theme.css`, Tippflächen/Fokus in `src/styles/touch.css`, Hilfsklassen `u-*` statt Inline-Styles in `src/styles/utils.css` |
| Dienst (macOS/Linux) | `scripts/service.sh` → `scripts/{install-macos-service,install-linux-service}.sh`, `docs/SETUP-Linux.md` |
| Sicherung, Wiederherstellen | `server/{backup,offsite,offsiteCrypto,bundle,restore,restore-cli,cliGuard,secretBox}.ts`, `scripts/update.sh` (+ `scripts/update.test.ts`) |
| Name, Version | `shared/app.ts` + `package.json`, `server/git.ts` |

Mehr nur bei Bedarf: `docs/ENTSCHEIDUNGEN.md` (warum etwas so ist – neue Grundsatz-Entscheidungen dort eintragen), `docs/ARCHITECTURE.md`, `docs/GUIDELINES.md`, `docs/API.md`, `docs/TESTING.md`, `docs/SETUP-macOS.md`, `docs/BACKLOG.md` (verschobene Ideen – Neues dort eintragen, wenn der Nutzer „Backlog“ sagt).

## Arbeitsablauf
1. Aufgabe ≥ 3 Schritte ⇒ Aufgabenliste.
2. Umsetzen ⇒ Unit-Test (+ Gegenprobe) ⇒ bei UI: e2e-Test.
3. `npm run check` grün (bei UI zusätzlich `npm run e2e`) ⇒ Commit ⇒ `git push`. **Gewollt geänderte Optik** nie direkt auf `main`: über Zweig + PR mit Skill **`/ship`** (dort auch Dependabot-PRs).
4. Bericht: was geändert · *geprüft* (wie) · *nicht prüfbar* · *offen* · ggf. Update-Befehl.

## Sparsam arbeiten (Tokens)
- Nur lesen, was die Aufgabe braucht: Datei gezielt (Zeilenbereich, `grep`), nicht ganz; `CHANGELOG.md` nur oben (`head -40`), Einträge unter „Unveröffentlicht“.
- Plugins, Skills und Review-Agenten gezielt: nur, wenn sie für diese Änderung einen Mehrwert bringen (z. B. Sicherheits-Review bei Login-Code, Design-Kritik bei neuer Ansicht), nicht routinemäßig bei jedem Schritt.
- Bilder kosten viel: nur ansehen, was zur Entscheidung nötig ist; nicht dieselbe Ansicht mehrfach.
- Ausgaben kürzen: `npm run check > log; status=$?` und nur bei Fehler `tail` lesen.

## Plugins (einsetzen, wo sie Mehrwert bringen, im Bericht nennen)
- Server- und UI-Plugins stehen in `.claude/rules/server.md` und `.claude/rules/ui.md` – sie laden automatisch, sobald Claude passende Dateien liest oder ändert. Browser-Tests: `.claude/rules/e2e.md`.
- **Größeres**: `feature-dev` + `feature-dev:code-reviewer`. Nur auf Wunsch: `/improve-codebase-architecture` (Vokabular `codebase-design`), `wizard` für Schritte, die nur der Nutzer erledigen kann, `/grill-me` (Plan vor größerer Funktion ausfragen), `/retro` (nach einer Sitzung: Anweisungen und Prüfungen verbessern; Stil `writing-for-agents`, gilt auch beim Ändern von CLAUDE.md/`.claude/rules/`) (Projekt-Skills aus mattpocock/skills, MIT), `product-management` für Specs/Roadmap (Ergebnis nach `docs/BACKLOG.md` bzw. `docs/PRODUKT.md`).
- **Code-Navigation**: `typescript-lsp` vor grep, wenn Symbole quer durch `src/`/`server/`/`shared/` gesucht werden; braucht `typescript-language-server` im PATH.
- Befunde sind Hinweise: erst im Code prüfen, dann umsetzen oder begründet verwerfen.

## Regeln
1. Typen zuerst in `shared/`; reine Logik dort oder in `src/lib/` – **mit Test** daneben (`*.test.ts`).
2. Server-Regeln (Eingaben, Rollen, `save`, Datenmodell, Imports): `.claude/rules/server.md`.
3. Geheimnisse (Feed-URLs, Hashes, Tokens) nie in Antworten.
4. Dateien < ~150 Zeilen, höchstens 250 (formatiert gezählt, `scripts/size.test.ts`; Stilvorlagen dürfen nur schrumpfen), Komponenten dünn, keine neuen Abhängigkeiten ohne Grund.
5. Touch-first (≥ 44 px), Ziel iPad-Safari. Löschen mit „Rückgängig“ statt Rückfrage.
6. Keine echten Namen/Adressen/Links – Beispiele „Nutzer 1“, „nutzer1“.
7. Commits: `feat:`/`fix:`/`refactor:`/`test:`/`docs:`/`build:`.

## Selbstkontrolle – Pflicht
1. **Erst lesen, dann behaupten**: Pfade, Props, Felder, Endpunkte nie aus dem Gedächtnis.
2. **Fremde APIs** nur, was `tsc` oder eine aktuelle offizielle Quelle (Link) belegt. Unsicher ⇒ sagen.
3. **Jede Änderung beweisen**: Logik ⇒ Test, der ohne Fix rot ist; UI ⇒ Screenshot + e2e; Bugfix ⇒ Ursache benennen.
4. **Nur melden, was gelaufen ist**; Zahlen nur aus echter Ausgabe.
5. **Doku = Code**: `server/docs.test.ts` prüft Pfade, `npm run …`-Befehle, Routen in `docs/API.md` und `.env.example`. Zahlen: Grenzen wie im Code, keine Messwerte von Hand (`server/docNumbers.test.ts`). Rot ⇒ Doku oder Code korrigieren, Test nie abschwächen.

## Stolperstellen
- Nie `npm run check | grep … && git commit` (Pipe verschluckt den Fehlercode): erst `npm run check > log; status=$?`.
- Cloud-Sitzungen: `.claude/hooks/session-start.sh` installiert die Pakete beim Start (nur wenn sich `package.json`/`package-lock.json` geändert haben).
- Commits als `dazzah87 <dazzah87@users.noreply.github.com>`; `data/`, `.env`, `e2e/.auth` nie committen.
