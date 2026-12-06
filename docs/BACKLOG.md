# Backlog

Bewusst verschobene Ideen – mit dem Grund, warum sie warten. Neues passend einsortieren, Erledigtes löschen. Bedingungen unter „Wartet auf andere“ zuletzt geprüft: 5.12.2026.

## Wartet auf andere

### IServ-Anbindung (Stundenplan)
- **Ziel:** Stundenplan des Kindes automatisch aus IServ statt von Hand.
- **Warum warten:** IServ bietet derzeit keine offizielle Schnittstelle bzw. keinen Kalender-Export für den Stundenplan (Stand 12/2026, IServ-Hilfe zum Modul „Stundenplan“). Inoffizielles Auslesen mit Eltern-Passwort ist unsicher und bricht bei Updates – nicht gewollt.
- **Weiter, sobald:** IServ oder die Schule einen ICS-Abo-Link / eine API für Eltern anbietet. Dann: Import in `shared/timetable.ts` (Zuordnung Stunde ↔ Uhrzeit) + Abgleich wie bei Feiertagen.
- **Schon heute möglich (ohne Code):** IServ-*Kalender* (Termine, Klausuren, Aufgaben) per CalDAV oder ICS-Link unter Einstellungen → Familie → Kalender verbinden → „Anderer (CalDAV)“. Mit IServ nicht getestet.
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
Vorbereitet: keine echten Namen oder Geheimnisse im Git-Verlauf (geprüft 4.12.2026), README/SECURITY/CONTRIBUTING für beide Fälle formuliert.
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

- **Ruhigere Termine**: Zieh-Griffe nur, wo Ziehen erlaubt ist; ab 3 gleichzeitigen Terminen eine Sammelkarte; Wochenraster nach den Terminen der Woche statt fest 8–20 Uhr; Monat nutzt die Kachelhöhe statt „+N“.
- **Aufgaben aufgeräumt**: Löschen per Wischen statt Mülleimer je Zeile; „Mein Tag“ als Symbol am Spaltenkopf; ein „+ Aufgabe“ statt Eingabezeile mit drei Knöpfen.
- **Schriftskala** (5 Größen als CSS-Werte) statt 84 Stellen mit freier Schrift unter 16 px; ohne Foto Initiale statt 🙂.
- **Wand-Kiosk-Anleitung** in der Ersteinrichtung: Geführter Zugriff, Auto-Sperre nie, „Optimiertes Laden“.

### 2. Verlässlichkeit im Alltag
- **Absturzschutz**: Fehlergrenze je Bereich mit „Neu laden“, Fehler lokal ins Server-Log (heute: weißer Bildschirm).
- **Tagwechsel um Mitternacht**: Aufgaben/„Mein Tag“/Kalender sofort neu laden (heute bis zu 10 Min. Verzug).
- **Zustandsseite**: Mac zuletzt wach, verpasste Erinnerungen, letzte Sicherung, Version je Gerät; „Neue Version – tippen zum Laden“, Wand-iPad lädt nachts selbst.
- **Wiederherstellen üben**: jährlicher Probelauf, der eine Sicherung prüft, ohne echte Daten anzufassen.
- **Zoom erlauben** (`user-scalable=no` entfernen) und iOS-Textgröße übernehmen.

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
- **Wochenziel für ältere Kinder** statt einzelner Sterne, optional mit Taschengeld.
- **Privater Kalender-Abo-Link** für Kompass-eigene Termine (nur lesen, standardmäßig aus, in README → Datenschutz).

### 5. Technik (erst bei Bedarf)
- **Feste Server-Zeit für Browser-Tests** (Umgebungsvariable): heute hängen Tests am echten Datum – rot nach Mitternacht oder sonntags.
- **Automatische Barrierefreiheits-Prüfung** im Browser-Test: jeder Knopf mit Namen, jede Tippfläche ≥ 44 px, alle Ansichten.
- **CSS aufteilen**: `components.css` (316 Zeilen) je Bereich; Werte für Schrift, Abstand, Rundung.
- **Mehr Bildvergleiche**: Tag-Ansicht, Dunkel, iPad hochkant.
- **Eine Datenschicht für alle Ansichten**: Kalender, Aufgaben, Erinnerungen, Wochenvorschau und Konflikte holen Termine über einen gemeinsamen Weg (heute leicht unterschiedlich) – Grundlage z. B. für „Jetzt & gleich“ und Erinnerungen.
- **Essensplaner** weiterentwickeln: Code vorhanden, standardmäßig aus (Einstellungen → Allgemein). Die Einkaufsliste ist inzwischen eigenständig schaltbar.

### 6. Umzug auf einen gemieteten Server (VPS)
- Bevorzugt kleiner VPS in Deutschland (Debian, monatlich kündbar); Seedbox nur mit root und wenn Dauerprogramme erlaubt sind.
- Umfang: Linux-Anleitung (analog zu SETUP-macOS), Installationsskript (Node 26 LTS, Dienst, Tailscale), nächtliche Sicherung von `data/`. Docker-Variante existiert (`docker-compose.yml`).
- **Beim Umzug beachten:** `docker-compose.yml` nutzt `env_file` mit `required: false` – braucht Docker Compose 2.24 oder neuer (`docker compose version`).
