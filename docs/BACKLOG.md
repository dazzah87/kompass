# Backlog

Ist-Stand, was als Nächstes kommen kann, und bewusst verschobene Ideen – jeweils mit dem Grund, warum sie warten. Neues passend einsortieren, Erledigtes löschen (es steht im CHANGELOG).

Stand: **29.12.2026** – Version 0.6.0 (18.12.), seitdem alles unter „Unveröffentlicht“ im CHANGELOG (bis zur Beta keine neuen Versionen).

## Phase bis Beta (Entscheidung 14.12.2026)
Kompass bleibt Experimentierfeld, bis der Nutzer es „Beta“ nennt: Funktionen werden ein- und wieder ausgebaut, das Design ändert sich. Danach beginnt **V0.1 in einem neuen GitHub-Repository**, von Anfang an richtig, sicher und neu aufgebaut. Bis dahin keine Arbeit in Release-Tags, Versionen und Datenstand-Pflege über das Nötige hinaus. Was wir hier lernen (Produktregeln, Tests, Betrieb), ist die Vorlage für den Neubau.

## Ist-Stand (Projekt-Review 12.12.2026, Funktionen ergänzt 29.12.2026)

**Was Kompass heute kann:** Familienkalender mit Tag, Woche, 2 Wochen und Monat, „Wer fährt, wer holt ab?“ und Vorschlägen aus bisherigen Terminen, Zwei-Wege-Abgleich mit Google, Outlook und iCloud/CalDAV, Kalender-Links, Feiertage und Schulferien. Stundenplan mit A/B-Wochen und Schulfrei-Tagen. Aufgaben mit Routinen, „Mein Tag“ für Kinder (Sterne, Stufen, Belohnungen, Wochenziel, Countdown, Vorlesen mit eigener Stimme), Listen und Einkauf. „Vorfreude“ mit Urlaubsplanung, Ferienbetreuung, Kita-Schließzeiten, Dienstreisen und Urlaubstagen je Person. „Lokales“ mit wichtigen Nummern und Sprechzeiten. Startseite mit allen Bereichen. Erinnerungen als Push (Termine, Aufgaben, Wochenvorschau, Dienstreise am Vorabend). Wand-iPad mit Eltern-PIN, Abend- und Ruhemodus, Familienfotos. Zusätze: „Musik“ (Radio und Plex, per AirPlay auf Boxen) mit „Kurz gemeldet“, Einkaufsliste mit Cookidoo.

**Betrieb:** Linux-Server (Seedbox, `/opt/kompass`, systemd), nur über Tailscale. Update mit `kompass-update` inkl. Rücknahme bei Fehlern, auf Wunsch jede Nacht von selbst (`AUTO_UPDATE=1`); Bauen ohne root-Rechte. Tägliche Sicherung plus verschlüsselte Sicherung am zweiten Ort, die jetzt auch abgeholt werden kann (PR 224). Mac nur noch zum Testen.

**Qualität:** Zahlen (Tests, Abdeckung, Größe des Startpakets) stehen bewusst nicht hier, sie veralten. Aktuell zeigt sie `npm run check`; die Grenzen stehen im Code und `server/docNumbers.test.ts` hält die Doku damit gleich. Ist das Startpaket nah an der Grenze: Neues in der Startansicht über `lazy.tsx` nachladen.

**Code-Review 12.12.2026** (Sicherheits-Review der Server-Routen und des neuen Bereichs „Home“, Suche nach still verschluckten Fehlern, Frontend-Review mit Blick auf Safari 16, Störfall-Analyse des Betriebs): keine ausnutzbare Lücke gefunden. Die Kleinigkeiten sind in PR 230 behoben, u. a. ein echter Fehler am Wand-iPad: Fenster standen auf iPadOS 16 nicht mittig (CSS, das Safari erst ab 17.6 kennt). Was größer ist oder eine Entscheidung braucht, steht unten.

**Stärken:** klare Produktregeln (`docs/PRODUKT.md`), konsequente Tests (Fehlerbehebung nur mit Test, der vorher rot war), Datenschutz als Standard (alles nach draußen anfangs aus), sorgfältige Rückfallebenen für Safari 16, Sicherung und Update mit Rücknahme.
**Schwächen:** Ausfälle bemerkt nur, wer in die App schaut; die Sicherung am zweiten Ort ist auf dem Server noch nicht eingerichtet und wurde noch nie echt zurückgespielt.

## Als Nächstes (Empfehlung, nach Wirkung)
1. **Sicherung am zweiten Ort einrichten und einmal echt zurückspielen (nur der Nutzer kann das).** `BACKUP_DIR` war auf dem Server am 12.12. leer (`docs/SETUP-Linux.md`). Das Werkzeug ist bereit und wird bei jedem `npm run check` echt durchgespielt (Smoke-Test). Offen ist die Übung mit der echten Datei am Mac: `docs/SETUP-Linux.md`, „Zurückspielen üben“. Dabei zeigt sich, ob die Datei beim Abholer ankommt und ob `BACKUP_PASSWORD` außerhalb des Servers aufbewahrt ist.
2. **Einmal am echten Wand-iPad und an den iPhones durchtippen (nur der Nutzer kann das):** Prüfliste in `docs/TESTING.md`, „Am echten iPad prüfen“.

## Offen aus dem Code-Review (12.12.2026)
Nach Wirkung sortiert. Alles Kleine ist in PR 230 erledigt, die meisten übrigen Punkte am 13.12. (CHANGELOG).

**Entschieden am 13.12.2026 (nicht wieder vorschlagen):** Eltern-Modus am Wand-iPad bleibt offen, solange gespeichert wird; er darf dort auch das eigene Profil ändern und Kalender verbinden; die Einkaufsliste schaltet sich auch mit Erinnerungen nach vier Wochen ab. Umgesetzt: Hinweis, bevor bzw. wenn die Anmeldung eines Handys abläuft (`docs/PRODUKT.md`).

**Verlässlichkeit:**
- Fällt ein Konto aus, gilt ein Zeitraum außerhalb seines letzten Stands als fehlend (Erinnerungen nennen ihn, `server/sourceStatus.ts`); Suche und Urlaubsplanung zeigen das noch nicht an.
- Zurückspielen einer Sicherung lädt sie noch ganz in den Speicher (Sichern geht seit 13.12. Stück für Stück); selten und von Hand, daher bisher nicht nötig.

**Sicherheit (gering, Angreifer bräuchte Zugang zum Tailnet):**
- Anmelde-Flut (bewusst so, Schutz vor Überlast): vier gleichzeitige Anmeldungen bremsen alle anderen kurz aus (`server/credentials.ts`, `server/throttle.ts`); sechs Tailnet-Geräte mit je fünf Fehlversuchen sperren ein Konto für alle Geräte bis zu einer Stunde. Geprüft am 13.12.: wegen „gerade zu viele“ abgewiesene Versuche zählen nicht als Fehlversuch (`server/throttle.test.ts`).


## Offen aus früheren Prüfungen (8.–10.12.2026)
- Nicht prüfbar in der Testumgebung (am iPad nachsehen): Silbentrennung im Monat (Chromium ohne deutsches Wörterbuch), Uhrzeit-/Datumsfelder im Formular (folgen der Gerätesprache).
- Vom Nutzer gestrichen (nicht wieder vorschlagen): Termine/Stundenplan in „Mein Tag“, Erinnerungen als Schritt der Ersteinrichtung, Fortschritt je Belohnung für Kinder, die nicht lesen, Hinweise an Eltern aus „Mein Tag“ (Einlösen, Wochenziel), Hinweis auf die Einkaufsliste unter „Listen“, Warnung am Zahnrad ohne Sicherung am zweiten Ort (Audit A7), Ausfall-Alarm von außen und „Mein Tag“ am Wand-iPad größer (beide 13.12.).

## Wartet auf andere
Zuletzt geprüft: 12.12.2026 (unverändert), Build-Werkzeuge und TypeScript 24.12.2026.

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
- TypeScript 7.0 ist erschienen, aber `typescript-eslint` (zuletzt 8.77) unterstützt nur TypeScript < 6.1. In `.github/dependabot.yml` sind TypeScript-Hauptversionen deshalb ausgeschlossen.
- **Weiter, sobald:** `npm view typescript-eslint peerDependencies` TypeScript 7 erlaubt. Dann Ausschluss entfernen, `typescript` auf `~7.0` heben, `npm run check`.

### Git-Verlauf bei GitHub bereinigen lassen
Das Repository ist seit 10.12.2026 öffentlich (Schutz, Prüfungen und Dependabot sind eingerichtet). Der Git-Verlauf wurde am 6.12.2026 von echten Vornamen bereinigt; GitHub hält alte Commits noch über PR 6 und direkte Links vor ⇒ GitHub-Support um Aufräumen bitten (Anleitung „Removing sensitive data from a repository“). Nur im GitHub-Konto möglich.

## Ideen für später (nach Nutzen sortiert)
Bewusst gestrichen (nicht wieder aufnehmen): Pinnwand, Termin in einem Satz, Siri und Teilen, Jahresrückblick, privater Kalender-Abo-Link, eigene größere Schrift fürs Wand-iPad, Ganztags-Chips über freie Nachbartage verlängern (14.12.2026), Kürzel als Personen-Gesicht (14.12.2026: nur Foto oder Symbol).

### Familienorganisation
- **„Mein Tag“ als Woche** (dritte Ansicht je Kind, etwa ab 12; Entwurf vom Nutzer am 29.12.2026 für später gewählt): „Meine Woche“ mit sieben Tagen (ein Punkt je Aufgabe, gefüllt = erledigt), darunter „Heute“ und „Später“; ohne Sterne, Bilder und Ziel, eigene Aufgaben für sich selbst. Anschluss: ein Eintrag in `KID_VIEWS` und `kidDayRules` (`shared/kidView.ts`). Weiter, sobald ein Kind so weit ist. Ein eigenes Login fürs Kind-Handy braucht erst eine Kind-Rolle (V0.1).
- **Neues Schuljahr**: Assistent im Stundenplan – Plan kopieren, Fächer übernehmen, „gültig ab“, alten archivieren. Passend vor dem Sommer 2027.
- **Reisen**: Zeitzone der Familie sichtbar, wenn ein iPhone woanders ist.

### Technik (erst bei Bedarf)

## Betrieb auf einem Server
Kompass läuft auf dem Linux-Server (`docs/SETUP-Linux.md`). Hier nur, was für andere Haushalte oder einen Umzug wichtig ist.
- **Grundsatz:** weiter **nur über Tailscale** erreichbar, nicht offen ins Internet (siehe `SECURITY.md`). Dafür braucht es **keine Domain** – Tailscale liefert die https-Adresse `*.ts.net`. Der Gratis-Tarif reicht (bis 6 Personen, Geräte unbegrenzt; Stand 12/2026).
- **Für andere Haushalte (Preise Stand 7.12.2026):**
  | Variante | Kosten | Bewertung |
  |---|---|---|
  | Mac als Server | 0 € | Mac muss an und wach bleiben, auch für Erinnerungen. |
  | Kleiner Rechner zuhause (Raspberry Pi 5 / Mini-PC) + Tailscale | einmalig grob 60–120 € (geschätzt), Strom ca. 1 €/Monat | läuft immer, Daten bleiben im Haus. |
  | Seedbox oder VPS in Deutschland, z. B. Hetzner CX23 (2 Kerne, 4 GB) + Tailscale | 7,13 €/Monat inkl. MwSt., Backups ab ca. 1,31 €/Monat | Unabhängig vom Haus; Daten liegen beim Anbieter. Seedbox nur mit root und wenn Dauerprogramme erlaubt sind. |
  | Oracle Cloud „Always Free“ (ARM) | 0 € | Nicht empfohlen: Gratis-Grenzen im Juni 2026 ohne Ankündigung halbiert. |
  | Öffentlich mit eigener Domain über Cloudflare Tunnel + Cloudflare Access (Login-Schranke) | Cloudflare gratis bis 50 Nutzer, Domain wenige €/Jahr | Nur wenn jemand **ohne** Tailscale-App zugreifen soll; Cloudflare sieht den Verkehr. `cloudflared` auf demselben Rechner erkennt der Server schon als Proxy. |
- **Nie:** Port im Router öffnen oder Tailscale Funnel – stellt Kompass ohne Schranke ins Internet.
- **Prüfliste nach einem Umzug:** `data/` und `.env` mitnehmen (enthält Push-Schlüssel), `PUBLIC_URL` auf die neue Adresse, Rückleitungs-Adressen bei Google/Microsoft anpassen (`docs/SYNC.md`), Sicherung verschlüsselt an einen **zweiten Ort** (`BACKUP_DIR`), auf dem VPS keine offenen Ports außer SSH (besser SSH nur über Tailscale) und automatische Sicherheitsupdates.
