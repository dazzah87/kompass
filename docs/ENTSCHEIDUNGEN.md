# Entscheidungen

Warum Kompass so gebaut ist, wie es ist. Je Eintrag: was entschieden wurde, warum und was daraus folgt. Neue Einträge oben
einsortieren und das Datum angeben. Wer eine Entscheidung ändern will, ergänzt den Eintrag, statt ihn zu löschen.
Gestrichene Ideen (nicht wieder vorschlagen) stehen in `docs/BACKLOG.md`, Regeln zur Bedienung in `docs/PRODUKT.md`,
Grundsätze der Optik in `DESIGN.md`.

## Vorgehen

**Kompass ist auf Dauer nur für diese Familie gebaut, Maßstab ist der eine Blick** (29.12.2026)
Andere Haushalte dürfen den Code nutzen, bestimmen aber nicht, was gebaut wird. Gelungen ist Kompass, wenn am Wand-iPad ein Blick genügt.
*Warum:* vom Nutzer so gewählt, beim Einrichten von `PRODUCT.md`.
*Folge:* Im Zweifel gewinnt die schnelle Übersicht vor einer zusätzlichen Funktion. `PRODUCT.md` fasst das für `/impeccable` zusammen; `docs/PRODUKT.md` und `DESIGN.md` gehen vor.

**Grundsätze für V0.1 schon jetzt umsetzen** (19.12.2026)
Die Liste aus der Bestandsaufnahme vom 19.12. (ein Name je Bereich, Formatierung überall, strenge Eingabeprüfung, zentrale Fehleranzeige, gemeinsamer Rahmen für Hintergrundaufgaben und Geheimnisse, Kern und Zusätze getrennt, Abdeckung je Datei, Safari-16-Prüfung gegen Browser-Daten, keine Zahlen von Hand in der Doku, ein Betriebsweg) wird schon in diesem Repository umgesetzt, in kleinen PRs.
*Warum:* Der Neubau als V0.1 soll auf erprobten Grundsätzen aufsetzen, nicht auf Plänen.
*Folge:* Docker ist entfernt (Image, Compose-Datei, CI-Prüfung). Betrieb nur noch als Dienst: Linux mit systemd, der Mac bleibt Rückfall.
*Kern und Zusätze (19.12.2026):* Zusätze liegen je Schicht unter `addons/<name>/` statt in einem gemeinsamen Ordner über alle Schichten. So bleiben Bau, Tests und Prüfungen unverändert; für V0.1 kann daraus ein Ordner je Zusatz werden. Vorlesen bleibt vom Kern aus aufrufbar (Kinder-Ansicht), nur die Technik dahinter ist Zusatz.

**Claude-Anweisungen aufgeteilt, Start-Hook für Cloud-Sitzungen** (16.12.2026)
`CLAUDE.md` enthält nur noch, was jede Aufgabe braucht. Regeln für Server, Oberfläche und Browser-Tests stehen in `.claude/rules/` und laden nur, wenn Claude passende Dateien liest oder ändert. Der PR-Ablauf ist der Skill `/ship` (`.claude/skills/ship/SKILL.md`). Cloud-Sitzungen installieren die Pakete beim Start selbst (`.claude/hooks/session-start.sh`, mit `npm ci`, damit `package-lock.json` unverändert bleibt).
*Warum:* weniger Tokens je Sitzung, wichtige Regeln gehen in einer langen Datei nicht unter, und `npm run check` läuft in jeder neuen Sitzung sofort.
*Folge:* `server/docs.test.ts` prüft auch die Pfade und Befehle in `.claude/rules/` und im Skill. Lokal (Mac) tut der Hook nichts.

**Phase bis Beta** (14.12.2026)
Kompass ist ein Experimentierfeld, bis der Nutzer es „Beta“ nennt. Danach beginnt V0.1 in einem neuen Repository.
*Warum:* Funktionen und Design sollen sich frei ändern dürfen. Der Neubau startet sauber statt mit gewachsenem Ballast.
*Folge:* keine Mühe in Release-Tags, Versionsnummern oder Datenstand-Pflege über das Nötige hinaus. Der Rückweg-Schutz bleibt.

**npm bleibt bei der Version, die Node mitbringt** (15.12.2026)
Auf dem Server läuft Node 26 LTS mit seinem npm 11. npm wird nicht einzeln hochgezogen; `.npmrc` schaltet den Hinweis auf neue Hauptversionen ab.
*Warum:* Das Node-Team gibt npm 12 erst Node 27 mit, nicht Node 22/24/26. Dessen wichtigste Neuerung (keine Installationsskripte der Pakete) setzt Kompass schon um: Server und Update installieren mit `--ignore-scripts`.
*Folge:* npm wechselt erst mit dem nächsten Node-LTS (dann `docs/SETUP-Linux.md` anpassen).

**Optik nur über einen eigenen Zweig, grüne PRs ohne Rückfrage übernehmen** (Dez. 2026)
*Warum:* `main` muss immer laufen, das Wand-iPad hängt am Server. Die Pflichtprüfungen in GitHub sind die Freigabe.
*Folge:* Optik-Änderungen kommen als PR mit Screenshot, neue Optik als höchstens zwei Entwürfe (`DESIGN.md`).

**Formatierung schrittweise** (14.12.2026)
Prettier prüft nur geänderte Dateien (`scripts/format.sh`).
*Warum:* Alles auf einmal hätte 537 Dateien umgeschrieben und die Git-Historie unlesbar gemacht.
*Folge:* Der Code wird nach und nach einheitlich. Dateien dürfen formatiert bis etwa 200 Zeilen lang sein.
*Geändert am 19.12.2026:* alles auf einmal formatiert, geprüft werden seitdem alle Dateien (auch CSS). Der Neubau als V0.1 kommt sowieso, die Git-Historie wiegt weniger als ehrliche Dateigrößen. Höchstens 250 Zeilen je Code-Datei, gezählt am formatierten Code; die großen Stilvorlagen dürfen nur noch schrumpfen (`scripts/size.test.ts`).

**Repository öffentlich** (10.12.2026)
*Warum:* GitHub-Actions-Minuten. Öffentliche Repositories prüfen ohne Grenze.
*Folge:* Echte Namen, Familiendaten und Geheimnisse nie in Code, Commits oder Doku. Sicherheitslücken nur privat melden (`SECURITY.md`).

## Betrieb

**Nächtliches Update, anfangs aus** (21.12.2026)
Mit `AUTO_UPDATE=1` aktualisiert sich der Linux-Server jede Nacht um 4 Uhr selbst, mit demselben Skript und derselben Rücknahme wie von Hand.
*Warum:* `main` ist immer geprüft, und niemand muss an das Update denken.
*Folge:* Ein Fehlschlag darf nicht unbemerkt bleiben, darum meldet ihn das Zahnrad (`docs/SETUP-Linux.md`, „Aktualisieren“).

**Als root nie über npm** (21.12.2026)
Update und Dienst starten auf dem Server direkt mit `bash scripts/…`.
*Warum:* npm sucht Programme zuerst in den installierten Paketen. Ein manipuliertes Paket bekäme so alle Rechte.
*Folge:* Die Anleitung für den Server nennt keine npm-Befehle. Wer dort etwas ergänzt, bleibt dabei.

**Linux-Server statt Mac, nur über Tailscale** (Dez. 2026)
Kompass läuft auf der Seedbox (Debian 12) als systemd-Dienst. Der Mac dient nur noch zum Testen und bleibt als Rückfall.
*Warum:* Der Server läuft immer. Tailscale liefert https und hält Kompass aus dem offenen Internet heraus.
*Folge:* Sicherheit hängt stark an Tailscale. Eine Regel, die nur Familiengeräte durchlässt, ist sinnvoll (Ziel K7).

**Eine JSON-Datei als Datenbank** (Grundregel)
Alles liegt in `data/db.json`, im Speicher gehalten und bei Änderungen neu geschrieben.
*Warum:* Für eine Familie reicht das. Sicherung und Zurückspielen sind eine Datei, ohne Datenbankdienst.
*Folge:* Was wächst, muss sich selbst begrenzen (Anmeldungen, Sterne-Protokoll, Orte, Kartenbilder, Sicherungen tun das). Die Größe steht unter Zustand. SQLite erst, wenn die Datei spürbar bremst (Ziel G4).
*Bestätigt für V0.1 (19.12.2026):* Auch der Neubau startet mit einer JSON-Datei; in Node eingebautes SQLite (`node:sqlite`) bleibt der vorgesehene nächste Schritt, falls die Datei bremst. V0.1 beginnt mit leerem Datenstand bei Version 1: Die Umbauschritte dieses Repositories wandern nicht mit, ein Schritt entsteht erst, wenn echte Daten ihn brauchen. Der Rückweg-Schutz (`assertNotNewer`) bleibt.

**Server mit Nodes eingebautem TypeScript** (Grundregel)
*Warum:* Kein Bauschritt für den Server, weniger Werkzeuge.
*Folge:* Relative Imports mit `.ts`, keine `enum`, `import type` für Typen. Eigene Typprüfung ohne DOM (`tsconfig.server.json`).

**Leere Migrationsschritte bleiben** (14.12.2026)
Schritte, die nur den Datenstand hochzählen, heißen `versionOnly` und werden nicht entfernt.
*Warum:* Eine ältere Version lehnt den neueren Datenstand ab, statt unbekannte Felder still zu verwerfen (Rückweg-Schutz).

## Geräte und Bedienung

**Ziel ist Safari 16 auf dem Wand-iPad** (Dez. 2026)
*Warum:* Das vorhandene Wand-iPad läuft mit iPadOS 16.7.
*Folge:* Neue Web-Technik nur mit Rückfallebene. Fehlendes darf schlichter aussehen, nie kaputt (`docs/produkt/wand-ipad.md`). Seit 19.12.2026 prüft eslint das gegen Browser-Daten; dafür kamen zwei Entwicklungs-Pakete dazu (`@eslint/css`, `eslint-plugin-compat`). Nicht erfasst: einzelne Methoden wie `AbortSignal.any` – dort gilt weiter Nachschlagen.

**Gesichter nur als Foto oder Symbol, keine Kürzel** (14.12.2026)
*Warum:* Buchstaben auf der Personenfarbe lasen sich in der Familie schlechter als ein Bild; Kinder erkennen Symbole sofort.
*Folge:* Ohne Foto und gewähltes Symbol zeigt Kompass ein noch freies Tier-Symbol (`shared/initial.ts`); die Auswahl „Aa“ entfällt.

**Woche ab heute nur als Geräte-Einstellung** (14.12.2026)
*Warum:* Am Wand-iPad zählen die nächsten sieben Tage, sonntags wäre Mo–So fast vorbei. Am iPhone bleibt Mo–So gewohnt.
*Folge:* „Woche beginnt: Montag/Heute“ je Gerät unter Anzeige → Kalender; Stundenplan bleibt Mo–Fr.

**Zoom gesperrt, keine eigene große Schrift fürs Wand-iPad** (Dez. 2026)
*Warum:* Kein Auto-Zoom in Eingabefelder, kein versehentliches Vergrößern am Wand-iPad.

**Löschen mit „Rückgängig“ statt Rückfrage** (Grundregel)
*Warum:* Am Touchscreen nerven Rückfragen. Ein Fehler lässt sich sofort zurücknehmen.

**Eltern-Modus bleibt offen, solange gespeichert wird** (13.12.2026)
Der Eltern-Modus darf am Wand-iPad auch das eigene Profil ändern und Kalender verbinden.
*Warum:* Wer gerade etwas pflegt, soll nicht mitten drin erneut die PIN eingeben müssen.

**Ungenutzte Bereiche blenden sich selbst aus** (Dez. 2026)
Nach vier Wochen ohne Benutzung schaltet Kompass Einkaufsliste, Stundenplan, Nummern oder Urlaub ab, Eltern sehen einen Hinweis.
*Warum:* Die Leiste soll nur zeigen, was die Familie wirklich nutzt.

**iPhone-Kalender mit Kopfzeile in einer Zeile** (14.12.2026)
Der Zeitraum ist der Knopf für Ansicht und „Heute“, die Personen liegen hinter einem Knopf. Die Uhrzeit steht nur in der Statusleiste.
*Warum:* Vorher kostete die Kopfzeile drei Zeilen, bevor der erste Termin kam. Gewählt aus zwei Entwürfen.

**Kopfzeile in jedem Bereich gleich** (29.12.2026)
Eine Titelzeile, rechts immer an derselben Stelle Personen, Wetter und Suche; das Datum steht neben dem Titel. Am iPhone liegen die Personen überall hinter einem Knopf wie im Kalender. Nur Kalender und Schule haben darunter eine Zeile mit Knöpfen.
*Warum:* Suche und Inhalt sprangen beim Wechsel des Bereichs, und am Wand-iPad kostete das Datum eine eigene Zeile.

**Form „Fläche & Kreis“, Sonnenbogen, Personen zugeklappt** (29.12.2026)
Helle Karten auf getönten Flächen statt Kästen mit Rahmen. Neben der großen Uhr der Startseite wandert die Sonne von Aufgang bis Untergang. Oben am iPad steht nur „Alle“, die Personen kommen beim Antippen und gleiten nach fünf Sekunden zurück.
*Warum:* Kompass sollte runder und eigener wirken, aber professionell und familienfreundlich bleiben. Gewählt aus Entwürfen; was verworfen wurde, steht in `DESIGN.md`.

## Datenschutz und fremde Dienste

**Alles nach draußen ist anfangs aus** (Grundregel)
*Warum:* Familiendaten verlassen den Rechner nie ungefragt. Neues, das Daten nach draußen schickt, kommt in die Liste im README.

**Fremde Dienste: nie Daten löschen wegen einer unerwarteten Antwort** (14.12.2026)
Ausfälle sind sichtbar, Bremsen der Anbieter werden respektiert. Inoffizielle Schnittstellen nur ohne gespeichertes Passwort (`docs/GUIDELINES.md`).
*Folge:* IServ wird nicht inoffiziell angebunden. Kompass wartet auf einen offiziellen Weg (`docs/BACKLOG.md`).

**Wie ein Gerät Kompass öffnet, wird nicht gespeichert** (14.12.2026)
„Als App“ oder „im Browser“ merkt sich der Server nur im Speicher je Anmeldung.
*Warum:* Für den Zustand reicht das. Ein neues Datenfeld wäre Datenstand-Pflege ohne Nutzen.
