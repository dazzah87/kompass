# Backlog

Bewusst verschobene Ideen – mit dem Grund, warum sie warten. Neues passend einsortieren, Erledigtes löschen. Bedingungen unter „Wartet auf andere“ zuletzt geprüft: 6.12.2026 (unverändert: IServ ohne Export, workbox-build 7.4.1 verlangt glob ^11, typescript-eslint 8.74 erlaubt TypeScript < 6.1).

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
- Dependabot-Vorschlag (PR #4) scheiterte: `typescript-eslint` 8.74 unterstützt nur TypeScript < 6.1.
- In `.github/dependabot.yml` sind TypeScript-Hauptversionen deshalb ausgeschlossen.
- **Weiter, sobald:** `npm view typescript-eslint peerDependencies` TypeScript 7 erlaubt. Dann Ausschluss entfernen, `typescript` auf `~7.0` heben, `npm run check`.

## Repository öffentlich machen (wenn gewünscht)
Vorbereitet: README/SECURITY/CONTRIBUTING für beide Fälle formuliert. Git-Verlauf am 6.12.2026 von echten Vornamen bereinigt; GitHub hält alte Commits noch über PR 6 und direkte Links vor ⇒ vor dem Umstellen den GitHub-Support um Aufräumen bitten (Anleitung „Removing sensitive data from a repository“).
Beim Umstellen (Settings → General → Change visibility):
- Verlauf noch einmal prüfen (echte Namen, Adressen, Kalender-Links, Tokens) – notfalls neues Repository mit sauberem Stand.
- Settings → Security: **Private vulnerability reporting**, **Secret scanning** und **Dependabot security updates** einschalten.
- Settings → Branches: Schutz für `main` (Prüfung „Check“ muss grün sein; bei privatem Repo nur mit GitHub Pro).
- SECURITY.md: Abschnitt „solange privat“ entfernen; CONTRIBUTING: Hinweis „privat“ entfernen; README-Schnellstart: Hinweis `gh auth login` entfernen.
- Alte Zweige aufräumen (`referenzbilder`, alte Dependabot-Zweige).

## Später (nach Nutzen sortiert)

### 1. Fürs Wand-Display im Alltag
- **Größere Schrift fürs Wand-iPad** (Einstellungen → Anzeige, nur dieses Gerät): aus drei Metern lesbar.
- **Familienfotos im Ruhemodus**: abends ruhige Diashow aus eigenen Fotos statt dunklem Bildschirm (bleibt lokal).
- **Pinnwand**: kurze Nachrichten an alle mit Ablaufdatum („Oma kommt um 15 Uhr“, „Turnbeutel einpacken“).
- **Abendmodus**: ab etwa 19 Uhr gedimmt und warm, Uhrzeit einstellbar – Licht am Abend hemmt bei Kindern das Schlafhormon (Hartstein 2022, Audit B11). Baut auf dem Ruhemodus auf.
- **Woche ruhiger**: „+“ an jedem Wochentag weglassen (Tippen in die Spalte reicht), getönte Karten, laufender Termin hervorgehoben, heutige Spalte leicht eingefärbt (Projektmanager-Review).
- **Wochenraster nach den Terminen** der Woche statt fest 8–20 Uhr; Monat nutzt die Kachelhöhe statt „+N“.
- **Schriftskala** (5 Größen) statt 13 Stufen: Die Stufen `--fs-*` in `src/styles/theme.css` gibt es schon – zusammenlegen geht dort zentral; am Wand-iPad mindestens 14 px.

### 2. Verlässlichkeit im Alltag
- **Wiederherstellen einmal echt üben**: eine echte Sicherung in einen Testordner oder auf einem zweiten Rechner zurückspielen (der Probelauf `npm run restore -- --probe` prüft nur). Eine Sicherung, die nie zurückgespielt wurde, ist keine.
- **Warnung, wenn die Sicherung am zweiten Ort fehlt** (Audit A7): heute steht „Noch nicht eingerichtet“ nur bei Daten & Sicherung; besser ein Punkt am Zahnrad wie bei verpassten Erinnerungen.
- **Live-Verbindung mit Herzschlag**: Safari kann eine tote Verbindung behalten – das Wand-iPad wirkt „online“, aktualisiert aber nicht. Regelmäßiges Lebenszeichen, sonst neu verbinden.
- **Zustandsseite**: letzte Sicherung, Version je Gerät (verpasste Erinnerungen und Ruhezustand stehen schon im Hinweis oben in den Einstellungen).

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
- **Tageszeit und Erinnerung trennen** (Audit B1): Kinderaufgaben brauchen heute eine Uhrzeit, um in „Mein Tag“ unter Morgens/Abends zu stehen – dadurch bekommen beide Eltern täglich Erinnerungen. Eigenes Feld „Tageszeit“, Datenmodell-Änderung mit Migration.
- **Krank oder schulfrei** (B7): Ganztags-Termin mit Schalter „schulfrei“ – „an Schultagen“ und Stundenplan setzen dann aus (auch für bewegliche Ferientage).
- **Erinnerung je Termin** (B8): Vorlauf am Termin statt nur je Login, länger als 2 Std., „am Vorabend“, auch für ganztägige Termine.
- **Personentyp „Verwandte“** (B9): Großeltern ohne Geburtsdatum gelten heute als Kind (erscheinen in „Mein Tag“, lösen Erinnerungen aus).
- **Sterne mit Augenmaß** (B10): je Aufgabe „ohne Stern weiterführen“, sobald sie Gewohnheit ist; **Wochenziel für ältere Kinder** statt einzelner Sterne, optional mit Taschengeld; nie Ranglisten zwischen Geschwistern (Deci/Koestner/Ryan 1999).
- **Privater Kalender-Abo-Link** für Kompass-eigene Termine (nur lesen, standardmäßig aus, in README → Datenschutz).

### 5. Technik (erst bei Bedarf)
- **Feste Server-Zeit für Browser-Tests** (Umgebungsvariable): heute hängen Tests am echten Datum – rot nach Mitternacht oder sonntags.
- **Barrierefreiheits-Prüfung ausweiten**: `e2e/barrierefrei.spec.ts` prüft Tippflächen in Kalender, Aufgaben, Listen und Einstellungen – fehlt noch: Stundenplan, Urlaub, Nummern, „Mein Tag“, Fenster; jeder Knopf mit Namen.
- **Mehr Bildvergleiche**: Tag-Ansicht, Dunkel, iPad hochkant.
- **Bildvergleich „Monat am iPad“ wackelt in GitHub Actions** (6.12.2026 zweimal rot, beim Wiederholen grün; lokal nie): Verdacht „+N“-Berechnung misst, bevor die Schrift geladen ist. Fehlerbilder ansehen (Artefakt `playwright-ergebnisse`), dann vor dem Bild auf `document.fonts.ready` warten oder die Messung nach dem Laden der Schrift wiederholen.
- **Essensplaner fertig machen oder entfernen**: Code vorhanden, standardmäßig aus (Einstellungen → Allgemein). Nach ein paar Wochen Alltag entscheiden; die Einkaufsliste ist eigenständig schaltbar und bleibt.

### 6. Umzug auf einen gemieteten Server (VPS)
- Bevorzugt kleiner VPS in Deutschland (Debian, monatlich kündbar); Seedbox nur mit root und wenn Dauerprogramme erlaubt sind.
- Umfang: Linux-Anleitung (analog zu SETUP-macOS), Installationsskript (Node 26 LTS, Dienst, Tailscale), nächtliche Sicherung von `data/`. Docker-Variante existiert (`docker-compose.yml`).
- **Beim Umzug beachten:** `docker-compose.yml` nutzt `env_file` mit `required: false` – braucht Docker Compose 2.24 oder neuer (`docker compose version`).
- **Grundsatz:** weiter **nur über Tailscale** erreichbar, nicht offen ins Internet (siehe `SECURITY.md`). Dafür braucht es **keine Domain** – Tailscale liefert die https-Adresse `*.ts.net`. Der Gratis-Tarif reicht (bis 6 Personen, Geräte unbegrenzt; Stand 12/2026).
- **Optionen (Preise Stand 7.12.2026):**
  | Variante | Kosten | Bewertung |
  |---|---|---|
  | Mac bleibt Server (heute) | 0 € | Mac muss an und wach bleiben, auch für Erinnerungen. |
  | Kleiner Rechner zuhause (Raspberry Pi 5 / Mini-PC) + Docker + Tailscale | einmalig grob 60–120 € (geschätzt), Strom ca. 1 €/Monat | **Empfehlung:** läuft immer, Daten bleiben im Haus. |
  | VPS in Deutschland, z. B. Hetzner CX23 (2 Kerne, 4 GB) + Tailscale | 7,13 €/Monat inkl. MwSt., Backups ab ca. 1,31 €/Monat | Unabhängig vom Haus; Daten liegen beim Anbieter. Zuletzt teils „nicht bestellbar“. |
  | Oracle Cloud „Always Free“ (ARM) | 0 € | Nicht empfohlen: Gratis-Grenzen im Juni 2026 ohne Ankündigung halbiert. |
  | Öffentlich mit eigener Domain über Cloudflare Tunnel + Cloudflare Access (Login-Schranke) | Cloudflare gratis bis 50 Nutzer, Domain wenige €/Jahr | Nur wenn jemand **ohne** Tailscale-App zugreifen soll; Cloudflare sieht den Verkehr. `cloudflared` auf demselben Rechner erkennt der Server schon als Proxy. |
- **Nie:** Port im Router öffnen oder Tailscale Funnel – stellt Kompass ohne Schranke ins Internet.
- **Zum Umzug gehört auch:** `data/` und `.env` mitnehmen (enthält Push-Schlüssel), `PUBLIC_URL` auf die neue Adresse, Rückleitungs-Adressen bei Google/Microsoft anpassen (`docs/SYNC.md`), Sicherung verschlüsselt an einen **zweiten Ort** (`BACKUP_DIR`), auf dem VPS keine offenen Ports außer SSH (besser SSH nur über Tailscale) und automatische Sicherheitsupdates.
