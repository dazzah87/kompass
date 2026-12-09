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

## Repository öffentlich machen (wenn gewünscht)
Vorbereitet: README/SECURITY/CONTRIBUTING für beide Fälle formuliert. Git-Verlauf am 6.12.2026 von echten Vornamen bereinigt; GitHub hält alte Commits noch über PR 6 und direkte Links vor ⇒ vor dem Umstellen den GitHub-Support um Aufräumen bitten (Anleitung „Removing sensitive data from a repository“).
Beim Umstellen (Settings → General → Change visibility):
- Verlauf noch einmal prüfen (echte Namen, Adressen, Kalender-Links, Tokens) – notfalls neues Repository mit sauberem Stand.
- Settings → Security: **Private vulnerability reporting**, **Secret scanning** und **Dependabot security updates** einschalten.
- Settings → Branches: Schutz für `main` (Prüfung „Check“ muss grün sein; bei privatem Repo nur mit GitHub Pro).
- SECURITY.md: Abschnitt „solange privat“ entfernen; CONTRIBUTING: Hinweis „privat“ entfernen; README-Schnellstart: Hinweis `gh auth login` entfernen.
- Alte `claude/*`-Zweige löschen, die schon übernommen sind.

## Aus dem Review vor 0.4 (8.12.2026)
Code-, UI- und Sicherheits-Review vor dem Release. Alle Punkte im Code nachgeprüft (Datei:Zeile), keiner ist ein Sicherheitsloch von außen. Ausführlich im Audit-Dokument des Projekts.

Die sechs Alltagsfehler (Google-Ort leeren, Serien-Ausnahmen, gelöschte Person, Login-Bremse über IPv6, „Aktualisieren“, Verschieben ohne Netz) sind behoben, siehe CHANGELOG.

**Kleinigkeiten (UI/Texte):** Monat ruhig wie die Woche, Symbol-Umbruch, VoiceOver in der Monats-Zelle und „NaN“ im Datumsfeld sind erledigt.

**Betrieb und Sicherheit:** erledigt (Cookie/HSTS bei `PUBLIC_URL=https://…` immer sicher, Update als root ohne Installationsskripte der Pakete, iCloud-Weiterleitung nur zu `*.icloud.com`, Sicherung meldet kein Scheitern beim Wegräumen alter Kopien, PIN-Änderung live ans Wand-iPad, nur „fetch failed“ gilt als Netzfehler). Offen: Bauen selbst läuft als root weiter – ganz sauber wäre ein eigener Bau-Nutzer (Ordner-Besitz auf dem Server ändern).

**Technische Schulden:** erledigt (Dateien geteilt, „Für wen?“ an einer Stelle, Offline-Rückgriff mit echtem Alter, Hilfsklassen statt fester Inline-Werte, Zeitlimit für Anfragen). Seit Audit 4 (G6) liegt keine Code-Datei mehr über 150 Zeilen.

## Aus der Prüfung vom 9.12.2026 (Code, UI, UX)
Nach B8, H5 und J8: Code-Review ohne offenen Fehler (der einzige Befund – Erinnerung beim Zusammenführen von Termin-Schreiber und B8 mitnehmen – ist erledigt). Offen aus UI und UX, nach Wirkung:

**Sollte bald:**
- **Gewählte Option kaum sichtbar** (hell/Holz): `.seg button.on` hebt sich nur 1,08:1 ab (`src/styles/forms.css`), Chips daneben sind petrol – einheitlich wie im Dunkeln (Pille).
- **Urlaubs-Kalender zu klein zum Tippen**: Tage 22 px hoch, 11 px Schrift (`.yd` in `src/styles/vacation.css`) – größer oder Monat zum Antippen aufklappen.
- **Zwei Felder ohne Gestaltung**: „Anspruch“ (`AllowanceCard.tsx`) und Routine-Uhrzeit (`RoutineSettings.tsx`) – Klasse `inline-input`.
- **Woche: oberste Stunde halb verdeckt** unter der Ganztags-Zeile (`TimeGrid.tsx` scrollt genau auf die volle Stunde).
- **Technischer Fehlertext beim Kalender-Link** („getaddrinfo ENOTFOUND …“, `CalendarRow.tsx`) – `plain()` aus `shared/problems.ts` nutzen.
- **Versions-Hinweis veraltet und rot**: nennt „am Mac npm run update“ (`VersionInfo.tsx`) – für alle „Neu laden“, für den Verwalter `kompass-update`, Messing statt Rot.
- **Server nicht erreichbar**: Text fragt nach WLAN (`settings/common.tsx`), unterwegs fehlt der Hinweis auf Tailscale (auch in der Offline-Leiste).
- **Sterne dreimal verschieden** für Kinder: oben gesamt, im Laden „zum Einlösen“, dazu „Diese Woche“ – bei eingeschalteten Belohnungen oben die einlösbaren zeigen.
- **Eltern merken Einlösen nicht**: nur Hinweis „sag den Eltern Bescheid“ – Hinweis am Zahnrad/bei Aufgaben (optional Push).
- **Push ohne Person**: Termin- und Aufgaben-Erinnerungen der Kinder nennen das Kind nicht (`shared/reminders.ts`, `shared/todoReminders.ts`); „Aufgabe für 18:00 Uhr – noch offen“ → „Noch offen (seit 18:00 Uhr)“.
- **Hinweis-Zeile führt im Kreis**: auf „Kalender“ zeigt sie „→ Allgemein“, dort „Ansehen“ zurück zu Kalender (`ProblemBanner.tsx`) – bei einem Hinweis direkt zum passenden Reiter.
- **„Mein Tag“: offene Karten blasser als erledigte** (Rand 1,43:1, Haken 2,66:1, `src/styles/kidday.css`).
- **Aufgaben-Spalten**: Knöpfe unten nicht auf einer Höhe (Kinder-Spalten haben drei).

**Später/klein:** sehr blasse Texte am Wand-iPad (erledigt, „nicht jetzt“), „Mein Tag“ aus der Ferne (12-px-Beschriftung, dünner Balken), Einstellungs-Umschalter am iPhone mit 12 px und „2 Woc…“, Hinweistexte beginnen mit „– “, „PIN falsch – bitte noch einmal.“, Wochenvorschau „+2“ → „+2 weitere“, Aufgaben „Erinnern“ vs. Termine „Erinnerung aufs Handy“, Zähler „Kalender verbinden (0/5)“, Hinweis bei Online-Terminen „Erinnerung stellst du in Google/Outlook ein“. Für Tests: Screenshots mit `animations: 'disabled'`, Dunkel-Design in den Ansichten selbst fotografieren.

## Später (nach Nutzen sortiert)

### 1. Fürs Wand-Display im Alltag
- **Familienfotos im Ruhemodus**: abends ruhige Diashow aus eigenen Fotos statt dunklem Bildschirm (bleibt lokal).
- **Wochenraster nach den Terminen** der Woche statt fester Spanne (Einstellungen → Kalender, Standard 6–22 Uhr); Monat nutzt die Kachelhöhe statt „+N“.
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
- **Erinnerung je Termin** (B8): Vorlauf am Termin statt nur je Login, länger als 2 Std., „am Vorabend“, auch für ganztägige Termine.
- **Sterne mit Augenmaß** (B10): je Aufgabe „ohne Stern weiterführen“, sobald sie Gewohnheit ist; **Wochenziel für ältere Kinder** statt einzelner Sterne, optional mit Taschengeld; nie Ranglisten zwischen Geschwistern (Deci/Koestner/Ryan 1999).
- **Privater Kalender-Abo-Link** für Kompass-eigene Termine (nur lesen, standardmäßig aus, in README → Datenschutz).

### 5. Technik (erst bei Bedarf)
- **Tiefere Module aus dem Architektur-Bericht (Audit J8, Rest)** – Sterne-Konto und Termin-Schreiber sind umgesetzt, offen:
  - **Kalenderquelle**: Zwischenspeicher, letzter guter Stand, Pause und Status für Kalender-Links (`server/calendar.ts`) und Konten (`server/sync/service.ts`, `backoff.ts`) in einem Modul mit Adaptern statt zweier Kopien und Text-Schlüsseln `konto\nkalender`.
  - **Hinweise als Server-Modul**: Grund einer Störung als Feld speichern (z. B. „neu verbinden“ aus `SyncError.reconnect`) statt ihn in `shared/problems.ts` per Textmuster zu erraten; die App holt eine fertige Liste statt fünf Abfragen. Braucht ein neues Feld ⇒ `DB_VERSION`++.
  - **Eltern-PIN als ein Modul** (setzen, löschen, entsperren, Stand) statt Route plus vier Helfer; Bremse und Eltern-Modus intern, Tests ohne Rücksetz-Hintertüren.
- **Barrierefreiheits-Prüfung ausweiten**: `e2e/barrierefrei.spec.ts` prüft Tippflächen in Kalender, Aufgaben, Listen und Einstellungen – fehlt noch: Stundenplan, Urlaub, Nummern, „Mein Tag“, Fenster; jeder Knopf mit Namen.
- **Mehr Bildvergleiche**: Tag-Ansicht, Dunkel, iPad hochkant.
- **Essensplaner fertig machen oder entfernen**: Code vorhanden, standardmäßig aus (Einstellungen → Allgemein). Nach ein paar Wochen Alltag entscheiden; die Einkaufsliste ist eigenständig schaltbar und bleibt.

### 6. Betrieb auf einem Server
- **Erledigt (12/2026):** Kompass läuft auf einer Seedbox (Debian 12) unter `/opt/kompass` als systemd-Dienst, nur über Tailscale erreichbar; Update mit `kompass-update`. Der Mac dient zum Testen und als Rückfall (Dienst dort mit `service:remove` entfernen, siehe `docs/SETUP-Linux.md`).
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
