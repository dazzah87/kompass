# Design „Kompass“ – Grundsätze

Was das Erscheinungsbild ausmacht und wie neue Optik entsteht. **Grundsätze, keine Pixel:** Werte stehen in
`src/styles/theme.css`, Regeln zu Werten und CSS in `docs/GUIDELINES.md`, Produktregeln in `docs/PRODUKT.md` (geht vor).
Bis zur Beta darf sich das Design ändern (`CLAUDE.md`). Was sich ändert, ändert sich aber nach diesen Grundsätzen.

## Wofür es gebaut ist
- **Ein Blick im Vorbeigehen.** Das Wand-iPad hängt im Flur. Was jetzt und heute ist, muss man aus zwei Metern lesen können, ohne zu tippen.
- **Ruhig statt bunt.** Farbe trägt Bedeutung (Person, Heute, Achtung), sie schmückt nicht. Eine Seite hat höchstens eine laute Stelle.
- **Familie, nicht Büro.** Warm und klar, keine Tabellen-Optik und kein Dashboard-Kachelwerk. Kinder sollen „Mein Tag“ ohne Lesen bedienen können.
- **Touch zuerst.** Alles zum Antippen ist mindestens 44 px groß. Was am iPad mit dem Finger nicht geht, gibt es nicht.

## Identität
- **Petrol und Messing auf Kartenpapier.** Petrol für Leiste und Knöpfe, Messing für Hinweise und den Eltern-Modus, ein heller, leicht grüner Papiergrund. Im Dunkeln dieselbe Familie, nicht ihr Gegenteil.
- **Rot heißt Heute oder Jetzt.** Bei Knöpfen ist Rot nur für Löschen erlaubt.
- **Personen haben ihre Farbe.** Sie liegt immer auf neutralem Grund (`--evbase`), damit zwei Personen nebeneinander lesbar bleiben.
- **Eine Schrift (Nunito).** Rangfolge entsteht über Größe und Stärke, nicht über weitere Schriften. Inter wurde ausprobiert und verworfen.

## Form „Kreis & Kante“
- **Inhalt ist fast eckig:** Karten, Termine, Spalten und Fenster. Kanten statt Schatten.
- **Was man antippt, ist rund:** Knöpfe, Reiter, Suche und Symbol-Knöpfe als Pille oder Kreis. Personen und Haken sind ebenfalls rund.
- **„Mein Tag“ der Kinder bleibt weich**, mit runden Ecken und großen Flächen. Es ist der einzige Bereich mit eigener Formsprache.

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
4. **Werte statt Zahlen:** Abstand, Rundung, Schrift und Farbe nur aus `src/styles/theme.css`. Neue Werte erst dort anlegen.
5. **Verworfenes notieren:** Was probiert und verworfen wurde, kommt mit Datum (und Grund, wenn bekannt) hierher. So wird es nicht noch einmal versucht.

## Verworfen
- **Holz-Design** (Dez. 2026): entfernt. Wer es hatte, bekam „Auto“.
- **Schrift Inter** (Dez. 2026): ausprobiert und zurück zu Nunito.
- **Karte „Heute“** (Dez. 2026): nach einem Tag wieder entfernt.
- **Emojis je Zeile bei den Nummern** (Dez. 2026): sechsmal dasselbe Symbol untereinander. Ersetzt durch ruhige Strich-Symbole an der Überschrift.
- **Lokales-Abschnitte als Farbkante, Register, einzelne Tasten, Karte, leise Liste** (16.12.2026): als Vorschau gebaut, gewählt wurde der getönte Kasten je Abschnitt. Ein Farbstreifen nur an einer Seite widerspricht ohnehin den Regeln von impeccable.
- **Startseite „Familienzeitung“** (17.12.2026): Titelseite mit Schlagzeile, Vorspann und Zeitungsschrift (Newsreader) als Entwurf gebaut; gewählt wurde der Stil der „Tagesbühne“. In ihrem ersten Entwurf störten eine große zweite Uhrzeit neben der Uhr oben und das doppelte Datum.
- **Startseite „Tagesbühne“** (17.12.2026): drei Varianten (Als Nächstes mit „In 40 Min.“, Fahrplan mit Bahnen je Person, Spalten je Person). Zu viel Information auf einmal; der Nutzer wünschte stattdessen den Stil einer ruhigen Wochenkarte mit großer Uhr und Wetter.
- **Startseite mit Wochenkarte** (17.12.2026): sieben weiche Tagesspalten mit Personen-Filter unter der großen Uhr. Der Nutzer wollte dort lieber den Fahrplan je Person aus der „Tagesbühne“.
