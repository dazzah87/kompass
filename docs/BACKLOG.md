# Backlog

Bewusst verschobene Ideen – mit dem Grund, warum sie warten. Stand: Version 0.3.0 (6.12.2026), Review vor 0.4 (8.12.2026) plus alles unter „Unveröffentlicht“ im CHANGELOG. Neues passend einsortieren, Erledigtes löschen. Bedingungen unter „Wartet auf andere“ zuletzt geprüft: 8.12.2026 (unverändert: workbox-build 7.4.1 verlangt glob ^11, typescript-eslint 8.75 erlaubt TypeScript < 6.1; IServ nicht erneut geprüft).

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

**Vor 0.4 beheben (Fehler, die die Familie merkt):**
- **Google: Ort oder Notiz lassen sich nicht leeren** – `toGoogle` (`server/sync/google.ts`) schickt leere Felder als `undefined`, Googles PATCH lässt sie dann stehen; nach dem Abgleich ist der alte Ort wieder da. Beim Ändern `''` senden (wie Outlook).
- **Serie zeitlich verschoben ⇒ ausgelassene Termine kommen zurück** – `server/events.ts` verwirft `skip`, sobald sich der Beginn-Zeitstempel ändert, auch wenn nur die Uhrzeit anders ist. Nur Starttag und Rhythmus vergleichen.
- **Person gelöscht ⇒ „Für wen?“ zeigt ins Leere** – `DELETE /members/:id` (`server/routes/family.ts`) räumt `eventPeople` nicht auf; Termine nur für diese Person erinnern dann niemanden. IDs dort entfernen wie bei `events`.
- **Login-Bremse über Tailscale per IPv6** – `ipKey` (`server/throttle.ts`) fasst IPv6 je /64 zusammen; alle Tailscale-Geräte (`fd7a:115c:a1e0::/48`) teilen sich dann einen Zähler, ein Gerät mit Vertippern sperrt alle. Für private Adressen (`fc00::/7`) die volle Adresse zählen; vorher einmal prüfen, was `tailscale serve` als Absender meldet.
- **„Aktualisieren“ in der Leiste ohne Fehlermeldung** – `src/components/Sidebar.tsx`: ist der Server weg, dreht sich das Symbol kurz und nichts passiert.
- **Verschieben im Raster ohne Netz** – `useMoveEvent.ts`: Meldung „nicht verschoben“, der Termin bleibt aber an der neuen Stelle stehen. Im Fehlerfall alten Stand zurückschreiben.

**Kleinigkeiten (UI/Texte):**
- Wochenkopf zeigt „Mo., 7“ (doppelter Punkt/Komma, `TimeGrid.tsx`) – „Mo. 7“.
- „Neu → Termin“ startet zur Minute genau (z. B. 12:52–13:52) statt zur nächsten vollen Stunde (`Sidebar.tsx` übergibt `new Date()`).
- Monatsansicht noch kräftig gefüllt, Woche seit „Woche ruhiger“ nur getönt – angleichen. Lange Titel mit Symbol brechen im Monat hinter dem Symbol um („🛒 / Wocheneinkauf“).
- Neue Einrichtung: Platzhalter-Personen gelten als Kinder (Stundenplan und „Mein Tag“ werden für alle angeboten), bis jemand als Elternteil verknüpft ist.
- Suche und Zustand (Verwaltung) zeigen bei Serverfehler nichts bzw. dauerhaft „wird geladen …“.
- Zugänglichkeit: Monats-Zelle ist ein Knopf mit Knöpfen darin (VoiceOver), `aria-current` in der Leiste fehlt, Fehlertext im Termin-Fenster ohne `role="alert"`, roter „keine Live-Verbindung“-Punkt ohne Namen.
- Datumsfeld im Termin leeren ⇒ „Ende“ wird `NaN` (`moveStartDate` in `src/lib/eventForm.ts`).

**Betrieb und Sicherheit (niedrig):**
- Cookie `Secure`/HSTS hängen an `X-Forwarded-Proto` vom Proxy; bei `PUBLIC_URL=https://…` immer setzen.
- Update läuft als root inkl. `npm ci` – Paket-Installationsskripte laufen damit als root. Bauen als eigener Nutzer, nur Neustart als root.
- CalDAV-Weiterleitung nimmt das Passwort zu allen Subdomains der Elterndomain mit (`server/sync/caldav.ts`); nur `*.icloud.com` erlauben.
- Sicherung am zweiten Ort meldet Fehler, wenn nur das Löschen einer alten Kopie scheitert (`server/offsite.ts`).
- Umschalten „Verwandte“ meldet `todos`/`timetables` nicht live; `save()` ohne Thema in `routes/pin.ts`, `push.ts`, `auth.ts`.
- Jeder `TypeError` im Abgleich gilt als „Anbieter nicht erreichbar“ (`server/sync/adapter.ts`) – Programmierfehler werden so versteckt.

**Technische Schulden:** Dateien über 150 Zeilen (`server/throttle.ts`, `server/routes/todos.ts`, `server/push/service.ts`, `shared/settings.ts`, `server/migrations.ts`); Kinder-Erkennung dreifach im Server; „Für wen?“-Zuordnung doppelt in `calendar.ts` und `sync/service.ts`; acht einzelne Uhren (`useNow`) am Dauer-iPad; Offline-Rückgriff stempelt alte Daten als frisch; feste Zahlen und Farben in Inline-Styles statt Design-Werten; `api.ts` ohne Zeitlimit.

## Später (nach Nutzen sortiert)

### 1. Fürs Wand-Display im Alltag
- **Größere Schrift fürs Wand-iPad** (Einstellungen → Anzeige, nur dieses Gerät): aus drei Metern lesbar.
- **Familienfotos im Ruhemodus**: abends ruhige Diashow aus eigenen Fotos statt dunklem Bildschirm (bleibt lokal).
- **Wochenraster nach den Terminen** der Woche statt fester Spanne (Einstellungen → Kalender, Standard 6–22 Uhr); Monat nutzt die Kachelhöhe statt „+N“.
- **Schriftskala** (5 Größen) statt 13 Stufen: Die Stufen `--fs-*` in `src/styles/theme.css` gibt es schon – zusammenlegen geht dort zentral; am Wand-iPad mindestens 14 px.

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
