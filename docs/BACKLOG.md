# Backlog

Ist-Stand, was als Nächstes kommen kann, und bewusst verschobene Ideen – jeweils mit dem Grund, warum sie warten. Neues passend einsortieren, Erledigtes löschen (es steht im CHANGELOG).

Stand: **12.12.2026** – Version 0.5.0 (10.12.) plus rund 30 Einträge unter „Unveröffentlicht“ im CHANGELOG.

## Ist-Stand (Projekt-Review 12.12.2026)

**Was Kompass heute kann:** Familienkalender mit Tag, Woche, 2 Wochen und Monat, Zwei-Wege-Abgleich mit Google, Outlook und iCloud/CalDAV, Kalender-Links, Feiertage und Schulferien. Stundenplan mit A/B-Wochen und Schulfrei-Tagen. Aufgaben mit Routinen, „Mein Tag“ für Kinder (Sterne, Stufen, Belohnungen, Wochenziel, Countdown, Vorlesen mit eigener Stimme), Listen und Einkauf. Urlaubsplanung mit Ferienbetreuung, Kita-Schließzeiten und Dienstreisen. Wichtige Nummern mit Sprechzeiten. Erinnerungen als Push (Termine, Aufgaben, Wochenvorschau, Dienstreise am Vorabend). Wand-iPad mit Eltern-PIN, Abend- und Ruhemodus, Familienfotos. Neu: Bereich „Home“ (Sonos, Radio, Waschmaschine/Trockner).

**Betrieb:** Linux-Server (Seedbox, `/opt/kompass`, systemd), nur über Tailscale. Update mit `kompass-update` inkl. Rücknahme bei Fehlern; Bauen ohne root-Rechte. Tägliche Sicherung plus verschlüsselte Sicherung am zweiten Ort, die jetzt auch abgeholt werden kann (PR 224). Mac nur noch zum Testen.

**Qualität (gemessen am 12.12.2026 mit `npm run check`):**
- rund 21 000 Zeilen Code (Server 7 200, gemeinsam 3 500, App 10 300) und 213 Testdateien mit gut 1 800 Tests (Stand mit PR 230); Abdeckung 96 % der Anweisungen, 91 % der Verzweigungen.
- 27 Browser-Testdateien (iPad und iPhone) in GitHub Actions, fünf Pflichtprüfungen vor jedem Übernehmen.
- `npm audit`: 0 Lücken, keine offenen Dependabot-Meldungen.
- Startpaket 135 von 136 KB – **fast voll**: Neues in der Startansicht muss über `lazy.tsx` nachgeladen werden.

**Code-Review 12.12.2026** (Sicherheits-Review der Server-Routen und des neuen Bereichs „Home“, Suche nach still verschluckten Fehlern, Frontend-Review mit Blick auf Safari 16, Störfall-Analyse des Betriebs): keine ausnutzbare Lücke gefunden. Die Kleinigkeiten sind in PR 230 behoben, u. a. ein echter Fehler am Wand-iPad: Fenster standen auf iPadOS 16 nicht mittig (CSS, das Safari erst ab 17.6 kennt). Was größer ist oder eine Entscheidung braucht, steht unten.

**Stärken:** klare Produktregeln (`docs/PRODUKT.md`), konsequente Tests (Fehlerbehebung nur mit Test, der vorher rot war), Datenschutz als Standard (alles nach draußen anfangs aus), sorgfältige Rückfallebenen für Safari 16, Sicherung und Update mit Rücknahme.
**Schwächen:** Ausfälle bemerkt nur, wer in die App schaut; viel Unveröffentlichtes seit 0.5.0; die Sicherung am zweiten Ort wurde noch nie echt zurückgespielt.

## Als Nächstes (Empfehlung, nach Wirkung)
1. **Ausfall-Alarm von außen.** Alle Warnungen erscheinen nur in der App. Bleibt der Dienst nach zehn Startversuchen aus (`StartLimitBurst` in `scripts/install-linux-service.sh`), ist die Platte voll (Seedbox teilt sie mit Downloads) oder ist Tailscale weg, fällt das erst am iPad auf – und Erinnerungen bleiben still aus. Vorschlag: kleiner systemd-Timer (alle 5 Min.), der `/api/health`, freien Platz (z. B. < 500 MB) und die Zeit-Synchronisierung prüft und dann eine Push-Nachricht (z. B. ntfy) oder einen Ping an healthchecks.io schickt. Dazu Tailscale-Schlüsselablauf für den Server abschalten (Tailscale-Verwaltung).
2. **Sicherung einmal echt zurückspielen.** Eine echte Sicherung vom zweiten Ort in einen Testordner zurückspielen, z. B. am Mac mit `DATA_DIR=./data-test` (der Probelauf `npm run restore -- --probe` prüft nur). Dabei prüfen: kommt die Datei wirklich beim Abholer an, ist `BACKUP_PASSWORD` außerhalb des Servers aufbewahrt, ist `secret.key` dabei. Danach: Punkt am Zahnrad, wenn die Sicherung am zweiten Ort fehlt (heute steht „Noch nicht eingerichtet“ nur unter Daten & Sicherung).
3. **Version 0.6.0 veröffentlichen.** Rund 30 Einträge seit 0.5.0 (Home, Nummern, Dienstreisen, Familienfotos, Vorlesestimme, Einstellungen neu geordnet). Vorher `/claude-security` laufen lassen (Pflicht vor Releases).
4. **Abendmodus senkt den Kontrast zu stark.** Der Schleier (`.evening-dim`) liegt ab 19 Uhr über jedem Design; Nebentexte (`--muted`) fallen unter 4,5:1 (hell 4,1, dunkel 3,7). Weil „Auto“ ab 20 Uhr dunkel schaltet, ist dunkel + Schleier zwischen 20 und 22 Uhr der Normalfall am Wand-iPad. Vorschlag: im Dunkeln deutlich schwächer oder aus, im Hellen `--muted` abends dunkler, `e2e/kontrast.spec.ts` um den Abendmodus ergänzen. Dabei klären, ob Abend (19 Uhr), Auto-dunkel (20 Uhr) und Ruhemodus (22 Uhr) drei Stufen bleiben sollen.
5. **„Mein Tag“ am Wand-iPad aus der Ferne lesbar.** Karten nur in einer Reihe, die untere Hälfte bleibt leer; 12-px-Beschriftung und dünner Balken. Größere Karten bzw. zwei Reihen.

## Offen aus dem Code-Review (12.12.2026)
Nach Wirkung sortiert. Alles Kleine ist in PR 230 erledigt.

**Braucht eine Entscheidung:**
- **Eltern-Modus am Wand-iPad ohne Obergrenze:** Jedes Speichern gibt wieder volle 2 Minuten (so gewollt, `docs/PRODUKT.md`); die 15-Minuten-Grenze gilt nur fürs Tippen ohne Speichern. Ein Kind, das alle 2 Minuten etwas speichert, hält den Eltern-Modus beliebig lange offen. Vorschlag: feste Obergrenze ab der PIN (z. B. 15 Min.), danach PIN neu (`server/elevation.ts`).
- **Wand-iPad im Eltern-Modus darf „Mein Profil“ ändern** (`PUT /me/profile` legt eine Person an und benennt das Wand-Login um) und Kalender-Konten verbinden. Klären, ob das am Wand-iPad gewollt ist; sonst `notWall` wie bei Passwort und Kurzbefehlen.
- **Einkaufsliste schaltet sich trotz Erinnerungen ab:** Nach vier Wochen ohne Öffnen geht „Einkauf“ aus – auch wenn darin Erinnerungen stehen, die dann still ausbleiben (`server/featureUse.ts`). Vorschlag: Bereiche mit offenen Erinnerungen nicht automatisch ausschalten.
- **Erinnerungen enden still, wenn die Anmeldung abläuft** (Verwalter 30 Tage, Eltern 90 Tage ohne Öffnen der App). Jetzt steht es im Protokoll; besser zusätzlich ein Hinweis am Zahnrad („Erinnerungen auf iPhone beendet – bitte neu anmelden“) oder eine Woche vorher warnen.

**Verlässlichkeit:**
- **Zwei Kompass-Dienste auf denselben Daten** (alter Mac-Dienst kommt zurück, zweiter Start von Hand) schreiben sich gegenseitig `db.json` kaputt – der zweite speichert schon vor dem Fehler „Port belegt“. Vorschlag: Sperrdatei `data/.lock` beim Start.
- **Update bricht ab, wenn die SSH-Verbindung abreißt:** zwischen Stopp und Start bleibt der Dienst aus. Vorschlag: `kompass-update` über `systemd-run` starten, dann läuft es unabhängig von der Sitzung.
- **Hängende Abfrage blockiert die Erinnerungsprüfung still** (kein Zeitlimit für die ganze Runde, keine Überlappungssperre). Vorschlag: Runde mit Zeitlimit, „letzte geklappte Prüfung“ in `/api/health`.
- **Leere Antwort von OpenHolidays ersetzt die Schulferien** ohne Hinweis (`server/holidays.ts`). Vorschlag: bei 0 Einträgen den alten Stand behalten und melden.
- **Kalender fehlt nach Neustart bis zu 2 Stunden unbemerkt:** `GET /events` sagt der App nicht, dass ein Kalender gerade gar nicht geladen ist; der Hinweis wartet die Schonfrist ab. Ebenso liefert ein Konto bei Ausfall außerhalb seines Abgleich-Fensters (−7 bis +56 Tage) still nichts (Suche, Urlaubsplanung).
- **Kaputte Termine in Kalender-Links:** der Grund steht nirgends im Protokoll (`server/ical.ts`), nur „einzelne Termine fehlerhaft“.
- Speicherbedarf: die Sicherung am zweiten Ort packt alle Fotos in den Speicher; keine `MemoryMax` im Dienst. Erst bei vielen Fotos relevant.

**Sicherheit (gering, Angreifer bräuchte Zugang zum Tailnet):**
- Anmelde-Flut: Versuche, die wegen „gerade zu viele“ abgewiesen werden, zählen trotzdem als Fehlversuch; vier gleichzeitige Anmeldungen bremsen alle anderen aus (`server/credentials.ts`, `server/throttle.ts`). Ebenso sperren sechs Tailnet-Geräte mit je fünf Fehlversuchen ein Konto für alle Geräte bis zu einer Stunde.
- `HOST` steht ohne `.env` auf `0.0.0.0` (Mac-Testbetrieb im WLAN erreichbar). Linux-Installer und Docker setzen es richtig.
- Kartenkacheln: ein Login kann das Stundenbudget (120 Kacheln) für alle verbrauchen.
- Home: Sonos-Befehle zählen nicht gegen das Tageskontingent; gleichzeitige Abfragen mehrerer Geräte werden nicht zusammengelegt; Trennen widerruft den Zugang nicht beim Anbieter (in `docs/HOME.md` erwähnen); Fehler einzelner Räume erscheinen als „nichts läuft“; Sonos zeigt unter Funktionen nie einen Fehler.

**App (klein):** Fotos hochladen am Wand-iPad fragt nach Ablauf des Eltern-Modus nicht nach der PIN, sondern zeigt einen Fehler (`src/api.ts`). An den zwei Tagen der Zeitumstellung kann der Startpunkt beim Scrollen der Woche eine Stunde daneben liegen (`src/lib/gridScroll.ts`).

## Offen aus früheren Prüfungen (8.–10.12.2026)
- **Uneinheitlich:** Die Spalte zeigt „Alles erledigt – super!“, während „Mein Tag“ derselben Person eine offene Aufgabe „für alle“ zählt.
- **Neue Einrichtung:** Platzhalter-Personen gelten als Kinder, bis Personen eingerichtet sind – nicht über verknüpfte Logins lösen (Verwalter ohne eigene Person ist üblich), eher über die Ersteinrichtung.
- Nicht prüfbar in der Testumgebung (am iPad nachsehen): Silbentrennung im Monat (Chromium ohne deutsches Wörterbuch), Uhrzeit-/Datumsfelder im Formular (folgen der Gerätesprache).
- Vom Nutzer gestrichen (nicht wieder vorschlagen): Termine/Stundenplan in „Mein Tag“, Erinnerungen als Schritt der Ersteinrichtung, Fortschritt je Belohnung für Kinder, die nicht lesen, Hinweise an Eltern aus „Mein Tag“ (Einlösen, Wochenziel), Hinweis auf die Einkaufsliste unter „Listen“.

## Wartet auf andere
Zuletzt geprüft: 12.12.2026 (unverändert).

### IServ-Anbindung (Stundenplan)
- **Ziel:** Stundenplan des Kindes automatisch aus IServ statt von Hand.
- **Warum warten:** IServ bietet derzeit keine offizielle Schnittstelle bzw. keinen Kalender-Export für den Stundenplan (Stand 12/2026, IServ-Hilfe zum Modul „Stundenplan“). Inoffizielles Auslesen mit Eltern-Passwort ist unsicher und bricht bei Updates – nicht gewollt.
- **Weiter, sobald:** IServ oder die Schule einen ICS-Abo-Link / eine API für Eltern anbietet. Dann: Import in `shared/timetable.ts` (Zuordnung Stunde ↔ Uhrzeit) + Abgleich wie bei Feiertagen.
- **Schon heute möglich (ohne Code):** IServ-*Kalender* (Termine, Klausuren, Aufgaben) per CalDAV oder ICS-Link unter Einstellungen → Kalender → Kalender verbinden → „Anderer (CalDAV)“. Mit IServ nicht getestet.
- **Kleine Vorstufen (optional):** „IServ“ als eigene Auswahl im Verbinden-Dialog mit Anleitung; Knopf „Vertretungsplan“ im Stundenplan, der den öffentlichen Plan-Link der Schule öffnet.

### Build-Werkzeuge: erzwungene glob-Version wieder entfernen
- `workbox-build` (über `vite-plugin-pwa`, zuletzt 7.4.1) verlangt `glob` ^11 mit bekannten Lücken (GHSA-3g3m-2fjr-6pw4, minimatch GHSA-g3hv-75wg-m249 / GHSA-c859-jr93-m5j4). Nur beim Bauen, nicht in der App.
- Übergangslösung: `overrides` in `package.json` erzwingt `glob` ^14.0.7 (workbox nutzt nur `globSync`). `npm audit`: 0 Lücken.
- **Weiter, sobald:** `npm view workbox-build@latest dependencies.glob` ≥ 14 verlangt. Dann `overrides` entfernen, `npm install`, `npm audit`, `npm run check`.

### TypeScript 7
- TypeScript 7.0 ist erschienen, aber `typescript-eslint` (zuletzt 8.75) unterstützt nur TypeScript < 6.1. In `.github/dependabot.yml` sind TypeScript-Hauptversionen deshalb ausgeschlossen.
- **Weiter, sobald:** `npm view typescript-eslint peerDependencies` TypeScript 7 erlaubt. Dann Ausschluss entfernen, `typescript` auf `~7.0` heben, `npm run check`.

### Git-Verlauf bei GitHub bereinigen lassen
Das Repository ist seit 10.12.2026 öffentlich (Schutz, Prüfungen und Dependabot sind eingerichtet). Der Git-Verlauf wurde am 6.12.2026 von echten Vornamen bereinigt; GitHub hält alte Commits noch über PR 6 und direkte Links vor ⇒ GitHub-Support um Aufräumen bitten (Anleitung „Removing sensitive data from a repository“). Nur im GitHub-Konto möglich.

## Ideen für später (nach Nutzen sortiert)
Bewusst gestrichen (nicht wieder aufnehmen): Pinnwand, Termin in einem Satz, Siri und Teilen, Resturlaub, Jahresrückblick, privater Kalender-Abo-Link, eigene größere Schrift fürs Wand-iPad.

### Schneller eintragen
- **Vorlagen für Wiederkehrendes** („Fußball“, „Elternabend“): gespeicherte Dauer/Person/Ort, Vorschläge aus bisherigen Einträgen.

### Familienorganisation
- **Wer fährt, wer holt ab?** Bei Kinderterminen einen Elternteil als Fahrer eintragen, am Termin und in der Woche sichtbar.
- **Neues Schuljahr**: Assistent im Stundenplan – Plan kopieren, Fächer übernehmen, „gültig ab“, alten archivieren. Passend vor dem Sommer 2027.
- **Reisen**: Zeitzone der Familie sichtbar, wenn ein iPhone woanders ist.
- **Urlaubstage zählen** (Jahresanspruch je Elternteil, verplant/übrig): am 9.12.2026 ausgeblendet, noch nicht gewollt. Daten und Rechnung bleiben (`Member.vacationDays`, `vacationUsed` in `shared/vacation.ts`); die Karte steht im Git-Verlauf (PR 179).

### Home
- Weitere Geräte erst bei Bedarf (z. B. Geschirrspüler über Home Connect); „Waschmaschine fertig“ als Push-Nachricht.

### Technik (erst bei Bedarf)
- **Kalenderquelle als ein Modul** (Rest aus dem Architektur-Bericht, Audit J8): Zwischenspeicher, letzter guter Stand, Pause und Status für Kalender-Links (`server/calendar.ts`) und Konten (`server/sync/service.ts`, `backoff.ts`) in einem Modul mit Adaptern statt zweier Kopien. Würde auch zwei Punkte aus dem Code-Review oben (fehlender Kalender, Abgleich-Fenster) an einer Stelle lösen.
- **Mehr Bildvergleiche**: Tag-Ansicht, Dunkel, iPad hochkant; Screenshots immer mit `animations: 'disabled'`.

## Betrieb auf einem Server
Kompass läuft auf dem Linux-Server (`docs/SETUP-Linux.md`). Hier nur, was für andere Haushalte oder einen Umzug wichtig ist.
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
- **Prüfliste nach einem Umzug:** `data/` und `.env` mitnehmen (enthält Push-Schlüssel), `PUBLIC_URL` auf die neue Adresse, Rückleitungs-Adressen bei Google/Microsoft/Sonos/Home Connect anpassen (`docs/SYNC.md`, `docs/HOME.md`), Sicherung verschlüsselt an einen **zweiten Ort** (`BACKUP_DIR`), auf dem VPS keine offenen Ports außer SSH (besser SSH nur über Tailscale) und automatische Sicherheitsupdates.
