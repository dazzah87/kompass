# Backlog

Bewusst verschobene Ideen – mit dem Grund, warum sie warten. Stand: 9.12.2026 – Version 0.4.0 plus alles unter „Unveröffentlicht“ im CHANGELOG (Kandidat für 0.4.1, bewusst noch nicht veröffentlicht). Neues passend einsortieren, Erledigtes löschen. Bedingungen unter „Wartet auf andere“ zuletzt geprüft: 8.12.2026 (unverändert: workbox-build 7.4.1 verlangt glob ^11, typescript-eslint 8.75 erlaubt TypeScript < 6.1; IServ nicht erneut geprüft).

## Wartet auf andere

### IServ-Anbindung (Stundenplan)
- **Ziel:** Stundenplan des Kindes automatisch aus IServ statt von Hand.
- **Warum warten:** IServ bietet derzeit keine offizielle Schnittstelle bzw. keinen Kalender-Export für den Stundenplan (Stand 12/2026, IServ-Hilfe zum Modul „Stundenplan“). Inoffizielles Auslesen mit Eltern-Passwort ist unsicher und bricht bei Updates – nicht gewollt.
- **Weiter, sobald:** IServ oder die Schule einen ICS-Abo-Link / eine API für Eltern anbietet. Dann: Import in `shared/timetable.ts` (Zuordnung Stunde ↔ Uhrzeit) + Abgleich wie bei Feiertagen.
- **Schon heute möglich (ohne Code):** IServ-*Kalender* (Termine, Klausuren, Aufgaben) per CalDAV oder ICS-Link unter Einstellungen → Kalender → Kalender verbinden → „Anderer (CalDAV)“. Mit IServ nicht getestet.
- **Kleine Vorstufen (optional):** „IServ“ als eigene Auswahl im Verbinden-Dialog mit Anleitung; Knopf „Vertretungsplan“ im Stundenplan, der den öffentlichen Plan-Link der Schule öffnet.

### Build-Werkzeuge: erzwungene glob-Version wieder entfernen
- `workbox-build` (über `vite-plugin-pwa`) verlangt `glob` 11 mit bekannten Lücken (GHSA-3g3m-2fjr-6pw4, minimatch GHSA-g3hv-75wg-m249 / GHSA-c859-jr93-m5j4). Nur beim Bauen, nicht in der App.
- Übergangslösung: `overrides` in `package.json` erzwingt `glob` ^14.0.7 (workbox nutzt nur `globSync`; Offline-Dateien beim Bauen geprüft: unverändert). `npm audit`: 0 Lücken.
- **Weiter, sobald:** `npm view workbox-build@latest dependencies.glob` ≥ 14 verlangt. Dann `overrides` entfernen, `npm install`, `npm audit`, `npm run check`.

### TypeScript 7
- Dependabot-Vorschlag (PR #4) scheiterte: `typescript-eslint` (zuletzt 8.75) unterstützt nur TypeScript < 6.1.
- In `.github/dependabot.yml` sind TypeScript-Hauptversionen deshalb ausgeschlossen.
- **Weiter, sobald:** `npm view typescript-eslint peerDependencies` TypeScript 7 erlaubt. Dann Ausschluss entfernen, `typescript` auf `~7.0` heben, `npm run check`.

## Offen aus dem Projekt-Review (9.12.2026)
Gesamtblick auf `main` (697ef88): Architektur, Code, Tests/CI, Betrieb, Doku. Geprüft mit `npm run check` (grün: 182 Testdateien, 1613 Tests, Startpaket 132 von 136 KB), Sicherheits-Review der Server-Routen (keine ausnutzbare Lücke gefunden) und Störfall-Analyse des Betriebs. UI/UX liefen in eigenen Prüfungen.

**Sollte bald:**
- **Repository ist öffentlich** (GitHub zeigt `visibility: public`), Doku geht aber von „privat“ aus (README, SECURITY, CONTRIBUTING, Abschnitt unten). Entscheiden: zurück auf privat oder die Liste unten abarbeiten (Secret scanning ist aus, Private vulnerability reporting nicht eingerichtet, alte Commits über PR 6). PR-Beschreibungen enthalten den Vornamen des Superadmins in der Zuordnungszeile.
- **`main` war am 9.12. rund 12 Stunden rot** (e2e-Fehler von 06:20 bis 17:55, gut 20 übernommene PRs dazwischen). Ursache: Browser-Tests laufen nur auf `main`, PR-Läufe für `claude/*`-Zweige werden übersprungen (Push-Lauf ohne e2e) – „grün“ heißt beim Übernehmen also nur `check` + Docker. Lösung: e2e auch für Pull Requests in `check.yml` (kostet Actions-Minuten) oder Regel „PR erst übernehmen, wenn `npm run e2e` lokal grün“ fest im Ablauf. Dazu bricht `cancel-in-progress` auf `main` Läufe ab, sodass manche Stände nie ganz geprüft werden.
- **Niemand merkt, wenn Kompass ausfällt**: Alle Warnungen erscheinen nur in der App. Bleibt der Dienst nach zehn Startversuchen aus (`StartLimitBurst`, `scripts/install-linux-service.sh`) oder ist die Platte voll (Seedbox teilt sie mit Downloads), fällt das erst auf, wenn jemand aufs iPad schaut. Vorschlag: kleiner Zeitplan-Job (Mac oder Server), der `/api/health` und freien Platz prüft und eine Push-Nachricht/Mail schickt.
- **Sicherung am zweiten Ort auf der Seedbox prüfen**: Ist `BACKUP_DIR` gesetzt und holt der Mac die Dateien wirklich ab? Nur diese Sicherung enthält `secret.key`. `BACKUP_PASSWORD` muss außerhalb des Servers aufbewahrt sein. Zusammen mit „Wiederherstellen einmal echt üben“ (unten) erledigen.

**Später/klein:**
- **Notfall-Kurzanleitung** in `docs/SETUP-Linux.md`: Dienst nach Startsperre wieder an (`npm run service:start`), Update hart abgebrochen (Pakete liegen in `.update/`, `npm run update` erneut), wo `BACKUP_PASSWORD` liegt, Uhrzeit prüfen (`timedatectl`).
- **Sicherung mit falscher Server-Uhr**: Eine Datei `db-<Zukunftsdatum>.json` sortiert sich als neueste (`listBackups` in `server/backup.ts` sortiert nach Namen) und würde beim Laden einer defekten `db.json` gewählt. Nach Änderungszeit sortieren oder Zukunftsdaten überspringen.
- **Push-Abo**: Das Entfernen eines gleichen Endpunkts läuft vor der Geräte-Grenze und ohne Prüfung, wem er gehört (`server/routes/push.ts`, Zeile ~50) – erst Grenze prüfen, nur eigene ersetzen.
- **Feed-Test verrät private Adressen**: „zeigt auf ein privates Netz“ statt allgemein „nicht erreichbar“ (`server/net.ts`, `POST /calendars/test`). Gering, da der Abruf trotzdem gesperrt ist.
- **Roadmap und Version**: „Unveröffentlicht“ im CHANGELOG ist schon über 120 Zeilen lang; die Roadmap-Seite steht noch auf 0.4.0. Nächste Version (0.5.0 statt 0.4.1, da viel Neues) ausrufen und Roadmap nachziehen.

## Repository ist öffentlich – Nacharbeiten
Seit spätestens 9.12.2026 öffentlich (siehe oben). Vorbereitet: README/SECURITY/CONTRIBUTING für beide Fälle formuliert. Git-Verlauf am 6.12.2026 von echten Vornamen bereinigt; GitHub hält alte Commits noch über PR 6 und direkte Links vor ⇒ vor dem Umstellen den GitHub-Support um Aufräumen bitten (Anleitung „Removing sensitive data from a repository“).
Beim Umstellen (Settings → General → Change visibility):
- Verlauf noch einmal prüfen (echte Namen, Adressen, Kalender-Links, Tokens) – notfalls neues Repository mit sauberem Stand.
- Settings → Security: **Private vulnerability reporting**, **Secret scanning** und **Dependabot security updates** einschalten.
- Settings → Branches: Schutz für `main` (Prüfung „Check“ muss grün sein; bei privatem Repo nur mit GitHub Pro).
- SECURITY.md: Abschnitt „solange privat“ entfernen; CONTRIBUTING: Hinweis „privat“ entfernen; README-Schnellstart: Hinweis `gh auth login` entfernen.
- Alte `claude/*`-Zweige löschen, die schon übernommen sind.

## Offen aus dem UX-Review (9.12.2026, Stand nach PR 161)
Abläufe geprüft mit Testfamilie (zwei Eltern-Logins, ein Kind, Wand-Login mit PIN) am iPhone und iPad, abends und tagsüber. Optik-Punkte stehen beim UI-Review, hier nur Abläufe. Noch nichts umgesetzt.

**Sollte bald:**
- **„Mein Tag“ ohne Termine und Stundenplan**: Das Kind sieht dort nur Aufgaben und Countdowns, nicht „⚽ 8:00 Fußball“ oder „Schule bis 10:40, heute Sport“ – dafür muss es in den Familienkalender. Vorschlag: eine Zeile „Heute“ mit den eigenen Terminen und Schulzeit, abends „Morgen“ (passt zu „Ranzen packen“: „Morgen Sport“), mit Vorlesen. `KidDayHost.tsx` lädt die Termine schon (nur für Countdown und schulfrei genutzt).
- **Eltern erfahren nichts aus „Mein Tag“** (erweitert „Eltern merken Einlösen nicht“ oben): Auch „Wochenziel erreicht – 3 € auszahlen“ steht nur als Hinweis unter Einstellungen → Kinder. Ein gemeinsamer Hinweis für Eltern (Eingelöstes, erreichtes Wochenziel, neue Stufe) statt drei Einzellösungen.
- **Erinnerungen fehlen in der Ersteinrichtung am Handy**: Nach dem ersten Login kommen Profil und „Deine Kalender“, nicht die Erinnerungen – der Hauptnutzen am Handy liegt versteckt unter Konto → Erinnerungen. Dritter Schritt „Erinnerungen aufs Handy“ (in der Home-Bildschirm-App direkt einschalten, in Safari die Anleitung aus `PhoneSetup.tsx`).

**Später/klein:**
- **„Deine Kalender“ widersprüchlich** (ohne eingerichteten Google-/Microsoft-Zugang): oben „neue Termine landen direkt im Kalender“, darunter „nur lesen … landen noch nicht in Google/Outlook“; „muss der Admin“ statt „Verwalter“; zwei Ausgänge („Abbrechen“ im Kasten, „Fertig“ unten) (`settings/CalendarAccounts.tsx`).
- **Angemeldete Geräte unlesbar**: Konto → Angemeldete Geräte zeigt den rohen Browser-Text („Mozilla/5.0 (iPhone; CPU …“), mehrere iPhones sind nicht zu unterscheiden. `deviceName()` aus `shared/reminders.ts` gibt es schon (Push nutzt es), Sitzungen speichern aber `user-agent` (`server/routes/auth.ts`).
- **„Person entfernen“ im eigenen Profil**: Konto → Mein Profil bietet an, sich selbst zu entfernen (mit Rückgängig). Gehört nur unter Familie.
- **Morgenroutine bis 18 Uhr**: „Anziehen“ steht nachmittags noch offen in „Mein Tag“ (Fenster bis zur nächsten Routine). Optional ein Ende („bis 09:00“), danach Unerledigtes still ausblenden – Produktregel, nur nach Rückfrage.
- **Belohnungen für Kinder, die nicht lesen**: Ob etwas erreichbar ist, steht nur klein als „noch 3 ⭐“; der Knopf „Belohnungen“ verrät es gar nicht. Besser: erreichbare Belohnung am Knopf zeigen, je Belohnung ein Fortschritt zum Sehen.
- **Einkaufsliste anfangs aus**: „Listen“ zeigt bei neuer Einrichtung nur To-Do ohne Hinweis, wo die Einkaufsliste ist – kurzer Hinweis mit Link zu Allgemein → Funktionen.

Gut gelöst (nicht anfassen): Abhaken durch erneutes Tippen zurück (Stern geht mit), Leerlauf schließt „Mein Tag“, Termine aus Online-Kalendern am Wand-iPad nur ansehen, „Für wen?“ mit eigener Person vorgewählt.
Nicht prüfbar hier: echtes Safari am Wand-iPad, Push auf dem iPhone, Google/Microsoft-Anmeldung.

## Offen aus den Prüfungen (8. und 9.12.2026)
Nach Wirkung sortiert; alles andere aus diesen Prüfungen ist erledigt (siehe CHANGELOG).

**Sollte bald:**
- **Server nicht erreichbar**: Text fragt nach WLAN (`settings/common.tsx`), unterwegs fehlt der Hinweis auf Tailscale (auch in der Offline-Leiste).
- **Eltern merken Einlösen nicht**: nur Hinweis „sag den Eltern Bescheid“ – Hinweis am Zahnrad/bei Aufgaben (optional Push).

**Später/klein:** Neue Einrichtung: Platzhalter-Personen gelten als Kinder, bis Personen eingerichtet sind – nicht über verknüpfte Logins lösen (Verwalter ohne eigene Person ist üblich; das nahm am 9.12. einer Familie „Mein Tag“), eher über die Ersteinrichtung. „Mein Tag“ aus der Ferne (12-px-Beschriftung, dünner Balken). Server: Das Bauen beim Update läuft noch als root – sauberer wäre ein eigener Bau-Nutzer (Ordner-Besitz auf dem Server ändern).

## Offen aus dem UI-Review (9.12.2026, Stand nach PR 161)
Geprüft auf iPad (hell, dunkel) und iPhone mit Testdaten. Erledigt sind Woche (laufender Termin verdeckte Nachbarn), Monat (Balken über Einträgen), Expedition, Aufgaben-Tafel, Überschneidungs-Rahmen und der laufende Termin im Dunkeln (siehe CHANGELOG). Offen, nach Wirkung sortiert:

- **„Mein Tag“ am Wand-iPad**: Karten nur in einer Reihe, untere Hälfte bleibt leer – größere Karten bzw. zwei Reihen füllen den Platz und sind aus der Ferne lesbar (passt zu „Mein Tag aus der Ferne“).
- **Uneinheitlich**: Spalte zeigt „Alles erledigt – super!“, während „Mein Tag“ derselben Person eine offene Aufgabe „für alle“ zählt.
- **Termin-Formular**: Häkchen an der gewählten Person überdeckt das Kürzel.
- **„Mein Tag“ iPhone**: „Noch 10 ⭐ bis 🥾 Wanderer“ bricht um; „Diese Woche ☆“ mit leerem Stern wirkt verloren.
- **To-Do für mehrere Personen**: Kreis nur in der Farbe der ersten Person.
- **Woche, schmaler Termin**: Zeit steht als „11:00 / 15:00“ in zwei Zeilen, der Strich hängt am Zeilenende.

Nicht prüfbar in der Testumgebung (am iPad nachsehen): Silbentrennung im Monat („Wochenei-nkauf“ – Chromium ohne deutsches Wörterbuch), Uhrzeit-/Datumsfelder im Formular (folgen der Gerätesprache).

## Offen aus dem Design-Review (9.12.2026)
Prüft das Designsystem als Ganzes (Werte in `src/styles/theme.css`, Themen hell/dunkel/Holz, Abendmodus). Darstellungsfehler einzelner Ansichten stehen beim UI-Review. Stärken: Design-Werte werden fast überall genutzt (`scale.test.ts`), Kontrast-Tests, „Kontrast erhöhen“, Rückfallebenen für Safari 16, Rücksicht auf „Bewegung reduzieren“.

**Sollte bald:**
- **Abendmodus senkt den Kontrast zu stark**: Der Schleier (`.evening-dim`, `rgb(70 32 0 / 0.3)`) liegt ab 19 Uhr über jedem Design. Nebentexte (`--muted`) fallen dadurch unter 4,5:1 – hell 4,1 (auf `--soft` 3,8), Holz 4,2/3,9, dunkel nur noch 3,7/3,4, Leistenbeschriftung 3,6. Weil „Auto“ ab 20 Uhr dunkel schaltet, ist dunkel + Schleier zwischen 20 und 22 Uhr der Normalfall am Wand-iPad. Vorschlag: Schleier im dunklen Design deutlich schwächer oder aus, im Hellen `--muted` abends dunkler; Kontrast-Test (`e2e/kontrast.spec.ts`) um den Abendmodus ergänzen. Dabei klären, ob Abend (19 Uhr), Auto-dunkel (20 Uhr) und Ruhemodus (22 Uhr) als drei Stufen gewollt sind oder zusammengelegt werden.
- **Hauptfarbe wechselt je Design**: Im Hellen sind gewählte Ansicht, Schalter und „Mein Tag“ Petrol (`--pill`), der Neu-Knopf aber Messing; im Dunklen ist alles Messing, auch die Uhrzeit. Das widerspricht dem Leitsatz „Messing als Zier“ in `theme.css`. Vorschlag: Rollen-Werte `--primary`/`--on-primary` (und `--on-brass` statt dreimal fest `#1d1606`) einführen und je Design festlegen, welche Farbe „gewählt/aktiv“ bedeutet.

**Später/klein:**
- **Skalen zu fein**: Abstand 14 Stufen im 2-px-Raster (`--space-9` bis `--space-13` zusammen nur ~20-mal genutzt), Rundung 8 Stufen (`--radius-md` 10 px neben `-lg` 12 px und `-xl` 14 px). Zusammen mit der Schriftskala (unten) auf ein 4-px-Raster mit ~8 Abständen und 4 Rundungen (klein, mittel, groß, rund) bringen.
- **Symbole**: Lucide-Symbole in 17 Größen (11–30 px, am häufigsten 18, 20, 15) und mit Strichstärken von 1,6 bis 3,5. Drei Größen (16/20/24) als Werte festlegen, Strichstärke einheitlich.
- **Bewegung ohne Werte**: rund 18 verschiedene Dauern (0,1–0,7 s) und 5 Kurven. `--dur-fast/-base/-slow` und eine Standardkurve einführen. Der Hinweis-Balken (`rise`, `calendar.css`) läuft auch bei „Bewegung reduzieren“.
- **Personenfarb-Streifen**: Markierungen links sind 3, 4, 5 oder 6 px breit, mal als Rand, mal als Schatten, einmal oben. Eine Breite (4 px) und eine Technik.
- **Feste Farben außerhalb der Themen**: Fenster-Schleier `rgba(15, 18, 25, …)` (Blaugrau statt Petrol), Haken `#1c2b2f`, Ruhemodus-Schrift `#b89a5c`, Familie-Zeichen `#17414a`. Als Werte in `theme.css` führen.
- **Emojis neben Linien-Symbolen**: rund 250 Emojis (Kinder, Vorlagen, Hinweise) neben Lucide. Für Kinder gewollt; Regel in `docs/GUIDELINES.md` festhalten, wo Emojis erlaubt sind (Inhalte, Kinderbereich) und wo nur Symbole (Bedienelemente, Warnungen statt ⚠).

## Später (nach Nutzen sortiert)

### 1. Fürs Wand-Display im Alltag
- **Familienfotos im Ruhemodus**: abends ruhige Diashow aus eigenen Fotos statt dunklem Bildschirm (bleibt lokal).
- **Schriftskala** (5 Größen) statt 13 Stufen: Seit Audit F10 nutzt alles die Stufen `--fs-*` aus `src/styles/theme.css` (geprüft von `src/styles/scale.test.ts`) – zusammenlegen geht jetzt dort zentral. Eine eigene größere Schrift fürs Wand-iPad (Audit C4) wird bewusst nicht umgesetzt.

### 2. Verlässlichkeit im Alltag
- **Wiederherstellen einmal echt üben**: eine echte Sicherung in einen Testordner zurückspielen, z. B. am Mac mit `DATA_DIR=./data-test` (der Probelauf `npm run restore -- --probe` prüft nur). Eine Sicherung, die nie zurückgespielt wurde, ist keine.
- **Warnung, wenn die Sicherung am zweiten Ort fehlt** (Audit A7): heute steht „Noch nicht eingerichtet“ nur bei Daten & Sicherung; besser ein Punkt am Zahnrad wie bei verpassten Erinnerungen.

### 3. Schneller eintragen
- **Termin in einem Satz**: „Zahnarzt Nutzer 3 Di 15:30“ ⇒ Titel, Person, Tag, Uhrzeit vorausgefüllt (reine Erkennung in `shared/`, gut testbar). Passt zum Formular mit „Mehr“.
- **Vorlagen für Wiederkehrendes** („Fußball“, „Elternabend“): gespeicherte Dauer/Person/Ort, Vorschläge aus bisherigen Einträgen.
- **Siri und Teilen** über iOS-Kurzbefehle und den vorhandenen API-Schlüssel („Hey Siri, trag Zahnarzt ein“).

### 4. Familienorganisation
- **Wer fährt, wer holt ab?** Bei Kinderterminen einen Elternteil als Fahrer eintragen, am Termin und in der Woche sichtbar.
- **Neues Schuljahr**: Assistent im Stundenplan – Plan kopieren, Fächer übernehmen, „gültig ab“, alten archivieren.
- **Reisen**: Reise als durchgehender Block; Zeitzone der Familie sichtbar, wenn ein iPhone woanders ist.
- **Ferienbetreuung**: Wochenplan „wer ist wann bei den Kindern“, aus den Urlauben der Eltern vorgeschlagen.
- **Resturlaub** mit Übertrag ins neue Jahr und Verfallsdatum.
- **Jahresrückblick** im Dezember (erledigte Aufgaben, Sterne, gemeinsame Urlaubstage).
- **Privater Kalender-Abo-Link** für Kompass-eigene Termine (nur lesen, standardmäßig aus, in README → Datenschutz).

### 5. Technik (erst bei Bedarf)
- **Tiefere Module aus dem Architektur-Bericht (Audit J8, Rest)** – Sterne-Konto, Termin-Schreiber, Eltern-PIN (`server/parentPin.ts`) und Hinweise (`server/problems.ts`) sind umgesetzt, offen:
  - **Kalenderquelle**: Zwischenspeicher, letzter guter Stand, Pause und Status für Kalender-Links (`server/calendar.ts`) und Konten (`server/sync/service.ts`, `backoff.ts`) in einem Modul mit Adaptern statt zweier Kopien und Text-Schlüsseln `konto\nkalender`.
- **Mehr Bildvergleiche**: Tag-Ansicht, Dunkel (in den Ansichten selbst), iPad hochkant; Screenshots immer mit `animations: 'disabled'`.

### 6. Betrieb auf einem Server
Kompass läuft auf dem Linux-Server (`docs/SETUP-Linux.md`). Hier nur noch, was für andere Haushalte oder einen Umzug wichtig ist.
- **Docker-Variante:** `docker-compose.yml` nutzt `env_file` mit `required: false` – braucht Docker Compose 2.24 oder neuer (`docker compose version`).
- **Grundsatz:** weiter **nur über Tailscale** erreichbar, nicht offen ins Internet (siehe `SECURITY.md`). Dafür braucht es **keine Domain** – Tailscale liefert die https-Adresse `*.ts.net`. Der Gratis-Tarif reicht (bis 6 Personen, Geräte unbegrenzt; Stand 12/2026).
- **Für andere Haushalte (Preise Stand 7.12.2026):**
  | Variante | Kosten | Bewertung |
  |---|---|---|
  | Mac als Server | 0 € | Mac muss an und wach bleiben, auch für Erinnerungen. |
  | Kleiner Rechner zuhause (Raspberry Pi 5 / Mini-PC) + Docker + Tailscale | einmalig grob 60–120 € (geschätzt), Strom ca. 1 €/Monat | läuft immer, Daten bleiben im Haus. |
  | Seedbox oder VPS in Deutschland, z. B. Hetzner CX23 (2 Kerne, 4 GB) + Tailscale | 7,13 €/Monat inkl. MwSt., Backups ab ca. 1,31 €/Monat | Unabhängig vom Haus; Daten liegen beim Anbieter. Seedbox nur mit root und wenn Dauerprogramme erlaubt sind. |
  | Oracle Cloud „Always Free“ (ARM) | 0 € | Nicht empfohlen: Gratis-Grenzen im Juni 2026 ohne Ankündigung halbiert. |
  | Öffentlich mit eigener Domain über Cloudflare Tunnel + Cloudflare Access (Login-Schranke) | Cloudflare gratis bis 50 Nutzer, Domain wenige €/Jahr | Nur wenn jemand **ohne** Tailscale-App zugreifen soll; Cloudflare sieht den Verkehr. `cloudflared` auf demselben Rechner erkennt der Server schon als Proxy. |
- **Nie:** Port im Router öffnen oder Tailscale Funnel – stellt Kompass ohne Schranke ins Internet.
- **Prüfliste nach einem Umzug:** `data/` und `.env` mitnehmen (enthält Push-Schlüssel), `PUBLIC_URL` auf die neue Adresse, Rückleitungs-Adressen bei Google/Microsoft anpassen (`docs/SYNC.md`), Sicherung verschlüsselt an einen **zweiten Ort** (`BACKUP_DIR`), auf dem VPS keine offenen Ports außer SSH (besser SSH nur über Tailscale) und automatische Sicherheitsupdates.
