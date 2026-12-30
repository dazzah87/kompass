# Kompass – Arbeitsanweisung für Claude

Familien-Dashboard (iPad-Wanddisplay + iPhones), MIT. Node 26 LTS (mind. 22.18). TypeScript: React-PWA (`src/`), Node/Hono-Server (`server/`), gemeinsame Typen/Logik (`shared/`). Daten in `data/db.json` (Kalender-Zugangsdaten darin verschlüsselt mit `data/secret.key`, `server/secretBox.ts`) – echte Familiendaten, für Claude gesperrt (`.claude/settings.json`).
Betrieb beim Nutzer: **Linux-Server** (Debian 12, Seedbox) unter `/opt/kompass`, systemd-Dienst, nur über Tailscale (https) – `docs/SETUP-Linux.md`. Der **Mac** (`~/Developer/Kompass`, zsh, Homebrew) dient nur zum Testen (`DATA_DIR=./data-test npm run dev`); sein launchd-Dienst ist aus und bleibt als Rückfall. Befehle nur für macOS/Unix. UI-Texte und Doku **Deutsch**, Code-Bezeichner Englisch. Antworten: Deutsch, knapp, ohne Fachjargon.
**Phase bis Beta** (Entscheidung des Nutzers, 14.12.2026): Kompass ist ein Experimentierfeld, bis der Nutzer es „Beta“ nennt – Funktionen und Design dürfen kommen und wieder gehen. Danach Neustart mit **V0.1 in einem neuen GitHub-Repository**, von Anfang an sauber und sicher aufgebaut. Bis dahin **keine Mühe in Release-Tags, Versionsnummern oder Datenstand-Pflege** über das Nötige hinaus (Rückweg-Schutz bleibt). Seit 29.12.2026 (Nutzer): kleine, mittlere und große Neuerungen sind wieder willkommen (vorher nur Feinschliff).
**Produktregeln** (Leiste, Einstellungen, Kalender, Aufgaben, Wand-iPad, Datenschutz): `docs/PRODUKT.md` (Übersicht + was überall gilt, je Bereich `docs/produkt/*.md`) – vor Änderungen den passenden Teil lesen. **Optik:** Grundsätze und Ablauf in `DESIGN.md`. `PRODUCT.md` ist nur die Kurzfassung für `/impeccable` (nachziehen, wenn sich dort Genanntes ändert).

## Befehle
- `npm run check` – **Pflicht vor Abschluss**: tsc (App + Server ohne DOM, `tsconfig.server.json`) → Formatierung aller Dateien (`npm run format`) → eslint (0 Warnungen) → vitest mit Schwellen (gesamt und je Datei, `scripts/coverage-floor.ts`) → build → Startpaket-Größe (sonst über `lazy.tsx` auslagern) → smoke-test
- `npx vitest run <datei>` – gezielt testen
- `npm run e2e` – Browser-Tests (`e2e/<bereich>.spec.ts`, Hilfen `e2e/helpers.ts`, iPad/iPhone), auch in GitHub Actions; wichtige Tests mit `{ tag: '@safari' }` laufen dort zusätzlich mit Safaris Technik (`npm run e2e:safari`)
- `npm run dev` – Server :8787 + Vite :5173 · `npm run icons` – App-Icons aus `public/icon.svg`
- Update beim Nutzer (am Ende nennen, wenn Server-/UI-Code geändert): auf dem Server `kompass-update` (führt `scripts/update.sh` als root aus; als root nie `npm run …`, siehe `docs/SETUP-Linux.md`); sonst kommt es nachts um 4 Uhr von selbst (`AUTO_UPDATE=1`)

## Karte (nur lesen, was die Aufgabe braucht)
| Thema | Dateien |
|---|---|
| Typen, Datenmodell | `shared/types.ts` (+ `shared/*-types.ts`, Termine `shared/event-types.ts`), `shared/settings.ts` (+ `shared/settings-types.ts`); `server/schema.ts` (`DB_VERSION`), `server/migrations.ts` (`STEPS`, `assertNotNewer`, 1–25 in `server/migrationsLegacy.ts`), `server/store.ts`, `server/people.ts` (Kind ja/nein: nur `isKid`/`kidIds`) |
| Termine, Serien, Feeds | `shared/recurrence.ts` → `server/calendar.ts` (Parsen `server/ical.ts`; Status/letzter Stand aller Quellen `server/sourceStatus.ts`); Abruf/SSRF `server/net.ts`; Anbieter `shared/providers.ts`; Demo `server/demo.ts` |
| Zwei-Wege-Sync | `server/sync/*` (`service.ts` lesen, `auth.ts` Token, `toEvent.ts` Umwandlung, `write.ts` schreiben, `backoff.ts` Pause bei Drosselung, `ics.ts`/`icsZone.ts` iCal), Zugangsdaten verschlüsselt `server/secretBox.ts`, `server/routes/{sync,syncEvents}.ts`, `src/lib/targets.ts`, `docs/SYNC.md` |
| Feiertage, Ferien | `shared/holidays.ts`, `server/holidays.ts` (Abruf `server/openHolidays.ts`) |
| „Schule“ (`school`, Stundenplan) | `shared/timetable.ts`, `server/routes/timetables.ts`, `src/components/school/*` |
| Erinnerungen (Push) | `shared/{reminders,weekPreview,todoReminders}.ts`, `server/push/*` (`send.ts` Versand, `service.ts` Prüfrunde), `public/push-sw.js`, `src/lib/push.ts` |
| Fotos, Karte im Termin | `shared/{image,geo}.ts`, `server/{geo.ts,routes/photos.ts}`, `src/lib/photo.ts` |
| Login, PIN, Bremse | `server/{auth,passwords,kdf,credentials,throttle,clientIp,elevation}.ts`, Eltern-PIN `server/parentPin.ts`, `shared/pin.ts`, `src/lib/pinGate.ts`, Wächter in `server/routes/util.ts` |
| API | `server/routes/<bereich>.ts` (verkettet), Sammlung `server/routes/index.ts` (`ApiType`), Prüfung `server/validate.ts` (+ `server/events.ts`); Client `src/api.ts`, `src/apiFamily.ts`, Abfrage-Schlüssel + Live-Sync `src/lib/queryKeys.ts` (Anschluss: Fehler, Zeitlimit, PIN `src/apiClient.ts`) |
| Startseite | `src/components/start/*` (iPad-Tafel `BoardView.tsx`, Sonnenbogen `SkyArc.tsx` + `src/lib/sky.ts`), `src/lib/{start,board}.ts` (Zeilenzahl nach Fensterhöhe), `src/styles/{start,start-board,start-board-days}.css` (+ `src/styles/start/`) |
| Kalender-UI | `src/components/calendar/*`, `src/lib/{date,layout,nowNext,drag,crowd,calMotion}.ts`, `shared/conflicts.ts` |
| Termin-Formular | `src/lib/eventForm.ts` + `src/components/event/*` |
| Aufgaben, „Mein Tag“, Sterne | `src/components/todos/*`, `shared/{todos,kidday,kidView,settled,routines,ranks,choreTemplates,countdown,rewards}.ts`, Sterne-Konto `server/stars.ts` (einziger Schreiber der Sterne-Felder) + `server/routes/stars.ts`, Pflege `server/todoMaintenance.ts` |
| Einkaufsliste ⇄ Cookidoo (Zusatz) | `shared/addons/cookidoo/cookidoo.ts` (Abgleich, rein), `server/addons/cookidoo/*` (`login.ts` Anmeldung, `api.ts` Liste, `service.ts` Runden, `seal.ts` verschlüsselt, `routes/cookidoo.ts`), `src/addons/cookidoo/*` |
| Bereich „Musik“ (Zusatz, Schlüssel `home`: Radio, Plex, AirPlay) | `shared/addons/music/*` (`home.ts` Sender, `parseOnAir`; `plex.ts`, `plexParse.ts`), `server/addons/music/*` (`plex/client.ts` Abruf, `plex/library.ts` Listen/Cover, `plex/stream.ts` Musik, `plex/seal.ts`, `logos.ts`, „Läuft gerade“ `icy.ts` + `onAir.ts`, `routes/home.ts`, `routes/plex.ts`), `src/addons/music/*` (`ui/` Ansicht, `lib/radio.ts` Player, `lib/logoFill.ts`), `docs/HOME.md` |
| „Kurz gemeldet“ (Zusatz: Mithören beim Nachrichtensender) | `shared/addons/news/*` (Abgleich nach dem Sinn `sense.ts`, Rückfall Wortabgleich `news.ts`, Stichwörter `heard.ts`, echte Fälle `news-cases.txt` – Protokollzeilen des Nutzers anhängen, Test `news-cases.test.ts`), `server/addons/news/*` (`news.ts`, `newsSources.ts`, `listen.ts`, `sense.ts`, `newsSense.ts`), `src/addons/news/News.tsx`, Spracherkennung `scripts/{listen.py,whisper.sh,sense.py}`, `docs/HOME.md` („Nachschärfen“) |
| Vorlesen (Zusatz) | `server/addons/tts/*` (`tts.ts`, `ttsEngines.ts`, `routes/tts.ts`), `src/addons/tts/*` (`speak.ts`, `ttsPlayer.ts`, `voice.ts`) |
| Kern und Zusätze | Zusätze liegen je Schicht unter `addons/<name>/`; wer von außen hineingreifen darf, steht in `scripts/addons.test.ts` (Liste darf nur schrumpfen) |
| Ungenutztes | `scripts/unused.test.ts` meldet Exporte, Stil-Namen, Design-Werte und API-Aufrufe ohne Verwendung ⇒ löschen bzw. ohne `export` |
| „Vorfreude“ (`vacation`, Urlaubstage `leave`), „Lokales“ (`contacts`) | `shared/{vacation,leave,contacts}.ts`, `src/components/{vacation,contacts}/*` |
| Dienstreisen, Fahrdienst | `shared/{business,tripTitle,tripNotice,away}.ts` (Reise am Titel erkennen, Hinweis am Vorabend), `shared/rides.ts`, `server/routes/rides.ts` |
| Bereiche an/aus | `shared/{features,featureUse,setupProfiles,navOrder}.ts`, `server/featureUse.ts` (Ungenutztes ausblenden) |
| Rückgängig, Doppel-Tipp | `src/lib/undo.ts` + `src/useUndo.ts`; `src/lib/taps.ts` + `src/hooks/taps.ts` (nicht über `isPending`) |
| Doppelanlage nach verlorener Antwort (`writeId`) | `src/lib/writeId.ts`, `server/writeId.ts` |
| Ortszeit | `shared/zone.ts`; Server rechnet überall in `TZ` (`server/config.ts`) |
| Offline, Updates, Absturz | `src/lib/{snapshot,offline,eventCache,swUpdate,crash,dayChange}.ts`, `server/{clientErrors,cacheHeaders}.ts` |
| Ruhemodus, Familienfotos, Hinweise, Wand-iPad | `shared/album.ts`, `server/routes/album.ts`, `src/lib/{quiet,kiosk,clock}.ts`, `shared/{problems,sleep,health}.ts` (Regeln der Hinweise), fertige Liste `server/problems.ts` (`GET /problems`, `useProblems` in `src/hooks/queries.ts`), Grund der Störung `server/errorKind.ts`, `server/macSleep.ts` |
| Hintergrundaufgaben, Geheimnisse, Netzfehler | Takt nur über `server/schedule.ts` (`startJob`, Zustand `server/jobs.ts`), was verschlüsselt gespeichert wird nur in `server/sealed.ts`, Netzfehler `server/netError.ts` → `server/errorKind.ts` |
| Laden bei Bedarf | `src/components/lazy.tsx`; Größengrenze in `scripts/check.sh` |
| Grundbausteine | `src/components/ui.tsx` (Modal, Field, …), Personenkreis `src/components/RingAvatar.tsx`, `src/components/overlays.tsx` (Popover, Toast, Warnhinweis); Adresse/Ansicht `src/hooks/route.ts`, Design anwenden `src/hooks/theme.ts` (+ `public/theme-boot.js` vor dem Laden); verschobene Seite nach dem Tippen zurücksetzen `src/lib/pageReset.ts`; Weiterscroll-Hinweis `src/lib/scrollHint.ts` + `src/lib/scrollHintWatch.ts` (Liste der Scrollflächen) |
| Einstellungen, Kopfzeile, Leiste | Namen der Bereiche nur in `src/lib/areas.ts`; `src/components/settings/*` (je Reiter eine Datei, Aufbau `index.tsx`), `src/components/header/*` (Personen am iPad zugeklappt: `PeopleFold.tsx`, `src/lib/peopleFold.ts`), `src/components/nav.ts` |
| Styles | `src/styles/<bereich>.css`, große Bereiche als Liste von Teilen in `src/styles/<bereich>/` (Reihenfolge zählt); ein Klassenname gehört zu einem Bereich (`src/styles/names.test.ts`); Design-Werte (`--space-*`, `--radius-*`, `--fs-*`, `--fw-*`) in `src/styles/theme/values.css`, Tippflächen/Fokus in `src/styles/touch.css`, Bewegung und Drücken in `src/styles/motion.css`, Hilfsklassen `u-*` statt Inline-Styles in `src/styles/utils.css` |
| Dienst (macOS/Linux) | `scripts/service.sh` → `scripts/{install-macos-service,install-linux-service}.sh`, `docs/SETUP-Linux.md`; nächtliches Update `scripts/auto-update.sh`, `{shared,server}/autoUpdate.ts` |
| Sicherung, Wiederherstellen | `server/{backup,offsite,offsiteCrypto,bundle,restore,restore-cli,cliGuard,secretBox}.ts`, `scripts/update.sh` (+ `scripts/update.test.ts`) |
| Name, Version | `shared/app.ts` + `package.json`, `server/git.ts` |

Mehr nur bei Bedarf: `docs/ENTSCHEIDUNGEN.md` (warum etwas so ist – neue Grundsatz-Entscheidungen dort eintragen), `docs/ARCHITECTURE.md`, `docs/GUIDELINES.md`, `docs/API.md`, `docs/TESTING.md`, `docs/SETUP-macOS.md`, `docs/BACKLOG.md` (verschobene Ideen – Neues dort eintragen, wenn der Nutzer „Backlog“ sagt).

## Arbeitsablauf
1. Aufgabe ≥ 3 Schritte ⇒ Aufgabenliste.
2. Umsetzen ⇒ Unit-Test (+ Gegenprobe) ⇒ bei UI: e2e-Test.
3. `npm run check` grün (bei UI zusätzlich `npm run e2e`) ⇒ Skill **`/ship`**: Zweig + PR, bei grünen Prüfungen ohne Rückfrage nach `main` (auch Doku und Dependabot). **Neue Optik**: Ablauf in `DESIGN.md`.
4. Bericht: was geändert · *geprüft* (wie) · *nicht prüfbar* · *offen* · ggf. Update-Befehl.

## Sparsam arbeiten (Tokens)
- Nur lesen, was die Aufgabe braucht: Datei gezielt (Zeilenbereich, `grep`), nicht ganz; `CHANGELOG.md` nur oben (`head -40`), Einträge unter „Unveröffentlicht“.
- Bilder kosten viel: nur ansehen, was zur Entscheidung nötig ist; nicht dieselbe Ansicht mehrfach.
- Ausgaben kürzen: `npm run check > /tmp/check.log; status=$?`, nur bei Fehler `tail` lesen. Nie `npm run check | grep … && git commit` (Pipe verschluckt den Fehlercode).

## Plugins (einsetzen, wo sie Mehrwert bringen, im Bericht nennen)
- Server- und UI-Plugins stehen in `.claude/rules/server.md` und `.claude/rules/ui.md` – sie laden automatisch, sobald Claude passende Dateien liest oder ändert. Browser-Tests: `.claude/rules/e2e.md`.
- **Größeres**: vorher `superpowers:brainstorming` und `superpowers:writing-plans` (Pläne nicht ins Repo), danach `pr-review-toolkit:code-reviewer` auf den Diff. Nur auf Wunsch: `/improve-codebase-architecture` (Vokabular `codebase-design`), `wizard` für Schritte, die nur der Nutzer erledigen kann, `/grill-me` (Plan vor größerer Funktion ausfragen), `/retro` (nach einer Sitzung: Anweisungen und Prüfungen verbessern; Stil `writing-for-agents`, gilt auch beim Ändern von CLAUDE.md/`.claude/rules/`) (Projekt-Skills aus mattpocock/skills, MIT).
- **Code-Navigation**: `typescript-lsp` vor grep, wenn Symbole quer durch `src/`/`server/`/`shared/` gesucht werden; braucht `typescript-language-server` im PATH (fehlt in Cloud-Sitzungen: dort grep).
- Befunde sind Hinweise: erst im Code prüfen, dann umsetzen oder begründet verwerfen.

## Skill-Vorrang
- Prozess (Reihenfolge, Planung, Verifikation): Superpowers.
- Kleine Änderungen (ein bis zwei Dateien, klarer Auftrag, kein neues Verhalten):
  ohne Brainstorming und Plan direkt umsetzen, danach verifizieren.
- Backend-Inhalte (Schema, Queries, Migrationen, Auth, Fehlerpfade): Backend Design,
  aufgerufen innerhalb des Superpowers-Ablaufs, nicht davor.
- Tests: TDD für neue Logik und Bugfixes; was getestet wird, entscheidet
  testing-with-discernment.
- Debugging: systematic-debugging; debugging-discipline nur bei Prod-/Staging-Vorfällen.
- Frontend: Impeccable für Gestaltung und Prüfung (critique, audit, polish),
  Modern Web Guidance für Technik. `DESIGN.md` und `docs/PRODUKT.md` gehen jedem Skill vor.
- UI-Prüfung und Screenshots: Playwright. Andere Browser nur, wenn ein Login nötig ist.
- Apple design nur für Gestenphysik heranziehen, wenn ich es verlange;
  die Stilrichtung bestimmt Impeccable.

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
- Cloud-Sitzungen: `.claude/hooks/session-start.sh` installiert die Pakete beim Start (nur wenn sich `package.json`/`package-lock.json` geändert haben). Fehlt `node_modules` (Sitzung außerhalb des Repos gestartet): `npm ci`.
- Commits als `dazzah87 <dazzah87@users.noreply.github.com>`; `data/`, `.env`, `e2e/.auth` nie committen.
