# Design „Kompass“ – Grundsätze

Was das Erscheinungsbild ausmacht und wie neue Optik entsteht. **Grundsätze, keine Pixel:** Werte stehen in
`src/styles/theme/values.css`, Regeln zu Werten und CSS in `docs/GUIDELINES.md`, Produktregeln in `docs/PRODUKT.md` (geht vor).
Bis zur Beta darf sich das Design ändern (`CLAUDE.md`). Was sich ändert, ändert sich aber nach diesen Grundsätzen.

## Wofür es gebaut ist

- **Ein Blick im Vorbeigehen.** Das Wand-iPad hängt im Flur. Was jetzt und heute ist, muss man aus zwei Metern lesen können, ohne zu tippen.
- **Ruhig statt bunt.** Farbe trägt Bedeutung (Person, Heute, Achtung), sie schmückt nicht. Eine Seite hat höchstens eine laute Stelle.
- **Familie, nicht Büro.** Warm und klar, keine Tabellen-Optik und kein Dashboard-Kachelwerk. Kinder sollen „Mein Tag“ ohne Lesen bedienen können.
- **Touch zuerst.** Alles zum Antippen ist mindestens 44 px groß. Was am iPad mit dem Finger nicht geht, gibt es nicht.

## Identität

- **Petrol und Messing auf Kartenpapier.** Petrol für Leiste und Knöpfe, Messing für Hinweise und den Eltern-Modus, ein heller, leicht grüner Papiergrund. Im Dunkeln dieselbe Familie, nicht ihr Gegenteil: Gewähltes und Knöpfe in hellem Petrol, Messing nur für Leisten-Pfeil, „Neu“, Sonne und Hinweise.
- **Rot heißt Heute oder Jetzt.** Bei Knöpfen ist Rot nur für Löschen erlaubt.
- **Personen haben ihre Farbe.** Sie liegt immer auf neutralem Grund (`--evbase`), damit zwei Personen nebeneinander lesbar bleiben.
- **Schlichte Strich-Symbole statt Emojis** (Wunsch des Nutzers, 30.12.2026): Neue Oberflächen bekommen keine Emojis, sie wirken schnell unprofessionell. Ferien, Feiertage, Geburtstage und die Startseite kommen ohne aus. Bestehende Ausnahmen: „Mein Tag“ der Kinder und selbst gewählte Bilder von Personen.
- **Eine Schrift (Nunito).** Rangfolge entsteht über Größe und Stärke, nicht über weitere Schriften. Inter wurde ausprobiert und verworfen.

## Form „Fläche & Kreis“

- **Helle Karten liegen auf getönten Flächen.** Kein Rahmen um eine Fläche. Karten darin haben höchstens eine feine Linie und einen Hauch Schatten.
- **Inhalt ist weich gerundet, außen runder als innen:** Flächen, Spalten und Fenster etwas stärker, Karten und Termine weniger, Chips am wenigsten.
- **Ecken überall gleich und nur leicht rund** (Wunsch des Nutzers, 29.12.2026): Startseite, Listen, Aufgaben und Einstellungen wirkten neben dem Kalender zu rund. Große Flächen sind seitdem kaum runder als Karten, Schilder wie „in 40 Min“ am wenigsten.
- **Die Personenfarbe ist ein runder Strich in der Karte** (`.u-stripe`), keine Kante. Im hellen Design steht dort die kräftige Variante (`--crs`, mindestens 3:1 auf dem Termin).
- **Was man antippt, ist rund:** Knöpfe, Reiter, Suche und Symbol-Knöpfe als Pille oder Kreis. Personen und Haken sind ebenfalls rund.
- **„Mein Tag“ der Kinder ist noch weicher**, mit großen Flächen. Es ist der einzige Bereich mit eigener Formsprache.

## Bewegung

- **Bewegung erklärt, woher etwas kommt** (Blättern im Kalender, Fenster öffnen), sie unterhält nicht. Sie ist kurz und ohne Federn.
- **„Bewegung reduzieren“ des Geräts gilt immer.** Dann gibt es nur Überblenden oder gar nichts.

## Wand-iPad und Safari 16

- **Das Wand-iPad ist der Maßstab:** iPadOS 16, im Querformat, den ganzen Tag an. Was dort ruckelt oder fehlt, ist ein Fehler, egal wie es am Mac aussieht.
- **Neue Web-Technik nur mit Rückfall.** Fehlt Safari 16 etwas, sieht es schlichter aus, bricht aber nie (`docs/PRODUKT.md`).
- **Abends und nachts wird es ruhiger:** Abenddimmen und Ruhemodus. Helle Flächen in der Nacht sind ein Fehler.

## Wie neue Optik entsteht

1. **Erst das Problem benennen.** „Wirkt alt“ reicht nicht. Gemeint ist zum Beispiel: „Am iPhone sieht man erst nach Scrollen den ersten Termin.“
2. **Höchstens zwei Entwürfe** auf eigenem Zweig, je ein Screenshot vom iPad (1180×820), vom iPhone nur, wenn das Layout dort anders ist.
3. **Der Nutzer wählt.** Erst danach wird ausgebaut. Kein Hin und Her in `main`, kein „einen Tag drin, dann wieder raus“.
4. **Werte statt Zahlen:** Abstand, Rundung, Schrift und Farbe nur aus `src/styles/theme/values.css`. Neue Werte erst dort anlegen.
5. **Verworfenes notieren:** Was probiert und verworfen wurde, kommt mit Datum (und Grund, wenn bekannt) hierher. So wird es nicht noch einmal versucht.

## Verworfen

- **Messing für alles Gewählte im dunklen Design** (bis 29.12.2026): Uhr, Reiter, Schalter und Knöpfe leuchteten gleichzeitig, das Auge fand keinen Halt.
- **Startseite, Entwurf A mit großen Titeln** (29.12.2026): Beginn und Titel in einer Zeile mit 22 px, ohne Ende, lange Titel gekürzt. Gewählt: Entwurf B mit ganzen Titeln, dort die Startzeit nicht extra groß.
- **Schriften Geist und Geist Mono** (29.12.2026): an der Startseite gezeigt, teils besser lesbar, der Nutzer bleibt trotzdem bei Nunito.
- **Leiste: Messing-Pfeil am offenen Bereich** (am iPad bis 29.12.2026): zu klein, der offene Bereich ging unter, und der Neu-Knopf war lauter. Am iPhone bleibt der Pfeil.
- **Leiste: Lasche am Kartenblatt** (29. bis 30.12.2026): Am echten Wand-iPad störten die starken Rundungen und der schmale dunkle Rand links, bei „Start“ war sie gequetscht. Gewählt: das **ruhige Feld**, etwas heller als die Leiste, hinter Symbol und Name in Weiß; dazu kleinere Symbole und Namen. Die zweite Möglichkeit, eine Lasche bis zum linken Rand, fiel weg.
- **Leiste: Skala mit wandernder Nadel** (29.12.2026): zweiter Entwurf neben der Lasche. Geblieben ist die Idee im Kleinen: Die Nadel im Start-Symbol dreht sich zum offenen Bereich (30.12.2026).
- **Leiste: helle Pille hinter dem Symbol des offenen Bereichs** (29.12.2026): als Entwurf neben dem Messing-Pfeil gezeigt.
- **Größeres Kompass-Logo oben in der Leiste** (bis 29.12.2026): ohne Beschriftung und mit eigenem Abstand, die Leiste wirkte dadurch ungleichmäßig. Jetzt ist der Kompass ein Punkt wie die anderen.
- **Form „Kreis & Kante“** (bis 29.12.2026): Inhalt fast eckig mit feinem Rahmen, nur Antippbares rund. Neben den runden Knöpfen und der runden Schrift wirkte es uneinheitlich. Abgelöst durch „Fläche & Kreis“.
- **Uhrzeit und Wetter in einem Block, Sonne mit Strahlen, Sterne in der Nacht** (29.12.2026): In einem Block ging die Uhrzeit zwischen Sonne und Wetter unter, Strahlen und Sterne waren zu viel. Gewählt: Gruß, sehr große Uhr und kleiner Sonnenbogen vor dem Himmel, darunter das Wetter als Widget mit einem Hauch Himmelblau: links heute, rechts drei Tage als Spalten. Ein früher Entwurf mit eigenem Wetter-Block fiel durch, weil die Uhr dort klein und verloren neben „Guten Tag“ stand. Zweiter Entwurf: Uhrzeit mittig unter einem breiten Bogen. Der Himmel ist die einzige Fläche außerhalb von Petrol und Messing.
- **Tagesnadel und Tagesband in der Startkarte** (29.12.2026): Eine Kompassnadel über einem Halbkreis als Tageszeit verstand der Nutzer nicht auf Anhieb. Das Band von 6 bis 22 Uhr mit den Terminen war die zweite Idee. Gewählt: Sonnenbogen.
- **Schriften Figtree und Rubik** (29.12.2026): in der Vorschau verglichen, der Nutzer bleibt bei Nunito.
- **Baukasten BoardUI** (29.12.2026): angesehen, nicht eingebaut (Tailwind, selbst recht allgemein). Übernommen ist nur die Idee heller Karten auf getönter Fläche.
- **Startseite: Termin bei der Uhr** (22.12.2026): Der laufende Termin groß in der Startkarte unter der Uhrzeit, dafür ohne die Wettertage. Gewählt: groß in der Liste unter „Heute“, die Startkarte bleibt.
- **Stundenplan mit Fächerfarben** (22.12.2026): Die Kacheln nutzten dieselben Farben wie die Personen, und mehrere Fächer teilten sich eine. Auch ein Entwurf mit kleinem Farbpunkt je Fach wurde verworfen. Gewählt: neutral, nur heute in der Farbe des Kindes.
- **Holz-Design** (Dez. 2026): entfernt. Wer es hatte, bekam „Auto“.
- **Schrift Inter** (Dez. 2026): ausprobiert und zurück zu Nunito.
- **Karte „Heute“** (Dez. 2026): nach einem Tag wieder entfernt.
- **Emojis je Zeile bei den Nummern** (Dez. 2026): sechsmal dasselbe Symbol untereinander. Ersetzt durch ruhige Strich-Symbole an der Überschrift.
- **Lokales-Abschnitte als Farbkante, Register, einzelne Tasten, Karte, leise Liste** (16.12.2026): als Vorschau gebaut, gewählt wurde der getönte Kasten je Abschnitt. Ein Farbstreifen nur an einer Seite widerspricht ohnehin den Regeln von impeccable.
- **Gleichzeitige Termine in der Woche** (18.12.2026): Entwürfe „Sammelkarte schon ab 2 Terminen“ und „nebeneinander nur mit Titel“ gebaut, der Nutzer lässt es wie es ist (nebeneinander mit Uhrzeit, Sammelkarte erst ab 3).
- **Design und Startansicht je Gerät** (bis 18.12.2026): „Familie“ als Wahl am Gerät plus eigene Zeile „… der Familie“ – zu kompliziert. Jetzt je eine Einstellung für alle Geräte.
- **Tafel-Entwürfe „Band“ und „Ruhig“** (21.12.2026): Band = Uhr und Wetter als breiter Streifen oben, Heute und Morgen nebeneinander, Bereiche als Reihe unten; Ruhig = ohne Kästen, Termine groß links, Uhr und Bereiche als Kacheln rechts. Gewählt wurden zwei Spalten (Startkarte mit Bereichen links, Termine rechts). Ebenso entfernt: Kasten „Familie“ mit Aufgaben je Person (nach einem Tag).
