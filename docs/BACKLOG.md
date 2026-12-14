# Backlog

Ist-Stand, was als Nächstes kommen kann, und bewusst verschobene Ideen – jeweils mit dem Grund, warum sie warten. Neues passend einsortieren, Erledigtes löschen (es steht im CHANGELOG).

Stand: **12.12.2026** – Version 0.5.0 (10.12.) plus rund 30 Einträge unter „Unveröffentlicht“ im CHANGELOG.

## Phase bis Beta (Entscheidung 14.12.2026)
Kompass bleibt Experimentierfeld, bis der Nutzer es „Beta“ nennt: Funktionen werden ein- und wieder ausgebaut, das Design ändert sich. Danach beginnt **V0.1 in einem neuen GitHub-Repository**, von Anfang an richtig, sicher und neu aufgebaut. Bis dahin keine Arbeit in Release-Tags, Versionen und Datenstand-Pflege über das Nötige hinaus. Was wir hier lernen (Produktregeln, Tests, Betrieb), ist die Vorlage für den Neubau.

## Ist-Stand (Projekt-Review 12.12.2026)

**Was Kompass heute kann:** Familienkalender mit Tag, Woche, 2 Wochen und Monat, Zwei-Wege-Abgleich mit Google, Outlook und iCloud/CalDAV, Kalender-Links, Feiertage und Schulferien. Stundenplan mit A/B-Wochen und Schulfrei-Tagen. Aufgaben mit Routinen, „Mein Tag“ für Kinder (Sterne, Stufen, Belohnungen, Wochenziel, Countdown, Vorlesen mit eigener Stimme), Listen und Einkauf. Urlaubsplanung mit Ferienbetreuung, Kita-Schließzeiten und Dienstreisen. Wichtige Nummern mit Sprechzeiten. Erinnerungen als Push (Termine, Aufgaben, Wochenvorschau, Dienstreise am Vorabend). Wand-iPad mit Eltern-PIN, Abend- und Ruhemodus, Familienfotos. Neu: Bereich „Musik“ (Radio, per AirPlay auf Boxen).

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
1. **Sicherung einmal echt zurückspielen (nur der Nutzer kann das).** Das Werkzeug ist bereit und wird bei jedem `npm run check` echt durchgespielt (Smoke-Test). Offen ist die Übung mit der echten Datei am Mac: `docs/SETUP-Linux.md`, „Zurückspielen üben“. Dabei zeigt sich, ob die Datei beim Abholer ankommt und ob `BACKUP_PASSWORD` außerhalb des Servers aufbewahrt ist.
2. **Version 0.6.0 veröffentlichen.** Rund 30 Einträge seit 0.5.0 (Home, Nummern, Dienstreisen, Familienfotos, Vorlesestimme, Einstellungen neu geordnet). Vorher `/claude-security` laufen lassen (Pflicht vor Releases).

## Offen aus dem Code-Review (12.12.2026)
Nach Wirkung sortiert. Alles Kleine ist in PR 230 erledigt, die meisten übrigen Punkte am 13.12. (CHANGELOG).

**Entschieden am 13.12.2026 (nicht wieder vorschlagen):** Eltern-Modus am Wand-iPad bleibt offen, solange gespeichert wird; er darf dort auch das eigene Profil ändern und Kalender verbinden; die Einkaufsliste schaltet sich auch mit Erinnerungen nach vier Wochen ab. Umgesetzt: Hinweis, bevor bzw. wenn die Anmeldung eines Handys abläuft (`docs/PRODUKT.md`).

**Verlässlichkeit:**
- Fällt ein Konto aus, gilt ein Zeitraum außerhalb seines letzten Stands als fehlend (Erinnerungen nennen ihn, `server/sourceStatus.ts`); Suche und Urlaubsplanung zeigen das noch nicht an.
- Zurückspielen einer Sicherung lädt sie noch ganz in den Speicher (Sichern geht seit 13.12. Stück für Stück); selten und von Hand, daher bisher nicht nötig.

**Sicherheit (gering, Angreifer bräuchte Zugang zum Tailnet):**
- Anmelde-Flut (bewusst so, Schutz vor Überlast): vier gleichzeitige Anmeldungen bremsen alle anderen kurz aus (`server/credentials.ts`, `server/throttle.ts`); sechs Tailnet-Geräte mit je fünf Fehlversuchen sperren ein Konto für alle Geräte bis zu einer Stunde. Geprüft am 13.12.: wegen „gerade zu viele“ abgewiesene Versuche zählen nicht als Fehlversuch (`server/throttle.test.ts`).


## Offen aus früheren Prüfungen (8.–10.12.2026)
- **Uneinheitlich:** Die Spalte zeigt „Alles erledigt – super!“, während „Mein Tag“ derselben Person eine offene Aufgabe „für alle“ zählt.
- Nicht prüfbar in der Testumgebung (am iPad nachsehen): Silbentrennung im Monat (Chromium ohne deutsches Wörterbuch), Uhrzeit-/Datumsfelder im Formular (folgen der Gerätesprache).
- Vom Nutzer gestrichen (nicht wieder vorschlagen): Termine/Stundenplan in „Mein Tag“, Erinnerungen als Schritt der Ersteinrichtung, Fortschritt je Belohnung für Kinder, die nicht lesen, Hinweise an Eltern aus „Mein Tag“ (Einlösen, Wochenziel), Hinweis auf die Einkaufsliste unter „Listen“, Warnung am Zahnrad ohne Sicherung am zweiten Ort (Audit A7), Ausfall-Alarm von außen und „Mein Tag“ am Wand-iPad größer (beide 13.12.).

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

### Musik
- **Freier Platz neben dem Radio:** Am iPad steht die Musik-Karte allein. Die Karte „Heute“ (Wetter, Termine, Aufgaben) war vom 13. bis 14.12.2026 drin und ist wieder raus. Gesucht ist eine neue Idee, die zum Radio passt. Wecker, Podcasts und Kinderprogramm sind schon abgelehnt. Die Karte steht im Git-Verlauf (PR 250).

### Technik (erst bei Bedarf)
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
- **Prüfliste nach einem Umzug:** `data/` und `.env` mitnehmen (enthält Push-Schlüssel), `PUBLIC_URL` auf die neue Adresse, Rückleitungs-Adressen bei Google/Microsoft anpassen (`docs/SYNC.md`), Sicherung verschlüsselt an einen **zweiten Ort** (`BACKUP_DIR`), auf dem VPS keine offenen Ports außer SSH (besser SSH nur über Tailscale) und automatische Sicherheitsupdates.
