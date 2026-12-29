# Produktregeln

Vom Nutzer festgelegt. Vor Änderungen an Leiste, Einstellungen, Kalender, Aufgaben, „Mein Tag“, Wand-iPad oder Datenschutz lesen; Abweichungen nur nach Rückfrage.

## Bereiche (je eine Datei, nur lesen, was die Aufgabe braucht)

| Bereich | Datei |
|---|---|
| Leiste, Plus-Menü, Einstellungs-Reiter | `docs/produkt/bedienung.md` |
| Kalender, Ansichten, Dienstreisen | `docs/produkt/kalender.md` |
| Erinnerungen, Ablauf der Anmeldung am Handy | `docs/produkt/erinnerungen.md` |
| Aufgaben, Listen, Routinen, Sterne, „Mein Tag“ | `docs/produkt/aufgaben.md` |
| Stundenplan, Schulfrei, Bereich „Vorfreude“ | `docs/produkt/schule-urlaub.md` |
| Lokales | `docs/produkt/nummern.md` |
| Wand-iPad, Eltern-PIN, Zoom, Mindestversion | `docs/produkt/wand-ipad.md` |
| Erscheinungsbild (Grundsätze, wie neue Optik entsteht) | `DESIGN.md` |

## Gilt überall

- Design „Kompass“ (Grundsätze und Ablauf für neue Optik: `DESIGN.md`; Petrol für Leiste und Knöpfe, Kartenpapier; Formstil **„Fläche & Kreis“** (29.12.2026): helle Karten auf getönten Flächen, weich gerundet (außen runder als innen), alles zum Antippen (Knöpfe, Reiter, Suche, Symbol-Knöpfe) als Pille oder Kreis, Personen und Haken rund; Schrift überall Nunito (Inter, Figtree und Rubik probiert und verworfen, Dez. 2026), „Mein Tag“ der Kinder mit eigenen, weicheren Stufen; Personenfarben im Dunkeln auf neutralem Grund (`--evbase`), Rot nur als Markierung für Heute/Jetzt – Knöpfe in der Knopffarbe, Rot bei Knöpfen nur für Löschen); **zwei Designs**: Hell und Dunkel, dazu „Auto“ (nachts dunkel) – das Holz-Design ist entfernt (Dez. 2026, wer es hatte, bekommt „Auto“) – nicht an Daely angelehnt, Name „Daely“ nie verwenden.
- **Weiterscrollen sichtbar** (Dez. 2026, vom Nutzer gewählt): Jede Scrollfläche blendet an der Seite weich aus, hinter der noch Inhalt liegt, und zeigt unten bzw. rechts einen kleinen Pfeil; Antippen scrollt ein Stück weiter (Tippfläche 44 px). Gilt auf allen Geräten, auch Safari 16 (`src/lib/scrollHintWatch.ts`; neue Scrollfläche dort eintragen). Verworfen: Pillen-Knopf „Mehr“.
- **Datenschutz:** Familiendaten verlassen den Rechner nie ungefragt. Alles, was nach draußen geht, ist in README → „Datenschutz“ aufgeführt und abschaltbar; Neues, das Daten nach draußen schickt, ist **standardmäßig aus** und kommt in diese Liste.
- Repository **öffentlich** (seit 10.12.2026, wegen der GitHub-Actions-Minuten): echte Namen, Familiendaten und Geheimnisse nie in Code, Commits oder Doku. Sicherheitslücken nur privat melden (`SECURITY.md`).
