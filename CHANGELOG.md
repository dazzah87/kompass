# Änderungen

Format angelehnt an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/). Versionen nach [SemVer](https://semver.org/lang/de/).

## Unveröffentlicht

- **Musik: „Kurz gemeldet“ ohne Stichworte, Meldungen treffsicherer:** Die gehörten Stichworte (oft falsch verstanden) stehen nicht mehr da; ohne passende Meldung zeigt das laufende Thema nur „Kompass sucht die Meldung dazu …“, ältere Themen ohne Meldung fallen weg. Eine Meldung passt erst, wenn mindestens zwei verschiedene gehörte Stichworte darin vorkommen – ein einzelnes Wort brachte z. B. Politik während einer Reportage über Wildkatzen.
- **Musik: „Kurz gemeldet“ ohne doppelte Überschrift:** Je Thema steht nur noch die Überschrift der Meldung mit ihrer Zusammenfassung; die gehörten Stichworte erscheinen nur, solange noch keine Meldung gefunden ist.
- **Musik: „Kurz gemeldet“ schneller:** Kompass hört in Stücken von 10 statt 20 Sekunden mit (Thema aus den letzten zwei Stücken), und die Karte fragt beim Mithören alle 5 statt 15 Sekunden nach – neue Themen erscheinen etwa doppelt so schnell.
- **iPad: Lautstärkeregler ausgeblendet:** Neuere iPadOS-Versionen nehmen die Lautstärke einer Seite nur zum Schein an, der Regler tat deshalb nichts. Am iPad und iPhone steht jetzt wieder „Lautstärke mit den Tasten am Gerät“.
- **Kein Fokus-Rahmen nach Mausklick:** Am Mac blieb nach einem Klick manchmal ein gelber Rahmen um einen Knopf der Leiste stehen. Nach Maus oder Finger zeigt Kompass ihn nicht mehr; mit der Tastatur (Tab) erscheint er wie gewohnt.
- **Musik: „Kurz gemeldet“ zeigt nur noch Gehörtes:** Die Schlagzeilen, die der Sender im Stream mitschickt, zählen nicht mehr – nur, was Kompass beim Mithören gehört hat. Im Kopf der Karte steht, ob es mithört („Hört mit“, „Mithören startet …“, „Mithören gestört“, „Mithören aus“).
- **Neuer Termin: Vorschläge aus bisherigen Terminen:** Ab zwei getippten Buchstaben stehen unter dem Titel passende frühere Termine („Schwimmkurs 90 Min · Hallenbad“). Antippen übernimmt Titel, Personen, Dauer und Ort; Datum und Beginn bleiben. Nichts zu pflegen.
- **Wer fährt, wer holt ab?** Bei Terminen mit Kind lässt sich freiwillig eintragen, wer hinbringt und wer abholt (Eltern oder Verwandte; nochmal antippen nimmt es heraus). Im Kalender zeigt ein kleines Auto am Termin, dass es eingetragen ist. Gilt nur in Kompass, bei Serien je einzelner Termin.
- **Urlaubstage zählen gestrichen:** Das Feld für den Jahresanspruch je Elternteil ist entfernt.
- **JAM FM: Titel wirklich lesbar:** Der Stream-Server von JAM FM beendet seine Kopfzeilen nur mit Zeilenumbruch ohne Wagenrücklauf; Node lehnte die Antwort deshalb ab („Missing expected CR“). Der Titel-Leser nimmt das jetzt hin.
- **Musik: Senderlogos im Player gleich groß:** JAM FM und 94,3 rs2 stehen links so groß wie radioeins und rbb24 Inforadio (höchstens 200 px).
- **Musik: „Kurz gemeldet“ hört mit:** Der Kompass-Rechner hört Inforadio selbst mit (Spracherkennung nur auf dem Rechner, nichts wird gespeichert) und zeigt zu dem, was gerade gesagt wird, die passende Meldung – auch jede einzelne Meldung in den Nachrichten. Wird mit `kompass-update` eingerichtet.
- **Musik: „Kurz gemeldet“ während der Nachrichten:** Laufen auf Inforadio die Nachrichten (:00, :20, :40), steht oben „Nachrichten“ mit den neuesten Meldungen statt des Themas davor, das der Sender noch mitschickt.
- **Musik: „Läuft gerade“ in den Farben von Cover und Sender:** Der Hintergrund nimmt dezent die Hauptfarbe des Album-Covers bzw. Senderlogos an (oben kräftiger, nach unten auslaufend), statt nur die Farbe aus der Cover-Ecke.
- **Musik: „Verbinde …“ statt „Läuft“, bis Ton kommt:** Beim Wechsel auf AirPlay-Boxen (z. B. Sonos) steht „Verbinde mit Boxen …“; kommt nach 20 Sekunden kein Ton, startet der Sender einmal neu.
- **Musik: „Kurz gemeldet“ mit rotem „Live“:** Das laufende Thema trägt rechts ein rotes, pulsierendes „Live“ statt „Gerade im Radio“; je Thema steht nur noch die passendste Meldung (tagesschau oder rbb24).
- **Mausrad scrollt auch über Terminen und Covern:** Stand der Zeiger über einem Termin, einem Album-Cover oder einem gekürzten Text, bewegte das Mausrad (Trackpad, iPad mit Tastatur) nichts. Ursache: die Sperre gegen das „Gummiband“ galt für jedes Element statt nur für die Scrollflächen.
- **Tests auch mit Safaris Technik:** Wichtige Browser-Tests laufen in GitHub zusätzlich mit WebKit, gleichzeitig mit den anderen; dazu Tests fürs Mausrad und eine kurze Prüfliste fürs echte iPad (`docs/TESTING.md`).
- **Musik: „Kurz gemeldet“ zeigt, was im Radio besprochen wird:** Je Thema, das Inforadio gerade nennt, ein Eintrag mit Uhrzeit (neuestes oben, höchstens 20) und den Meldungen dazu. Musik, Werbung und allgemeine Meldungen ohne Bezug fallen weg. Kompass sucht dafür gezielt bei tagesschau und fragt alle 15 s nach. Fällt eine Quelle aus, bleibt ihr letzter Stand; oben steht „Stand 23:20“ bzw. „Nicht aktuell“.
- **Scroll-Pfeil zum Antippen:** Der kleine Pfeil am Rand einer Scrollfläche ist jetzt auch ein Knopf. Antippen scrollt ein Stück weiter nach unten bzw. rechts.
- **Radio: Umlaute im Titel:** Sender, die Interpret und Titel in Latin-1 statt UTF-8 schicken, zeigen „Ärzte“ statt „�rzte“. Der Weiterscroll-Hinweis gibt Flächen verschwundener Ansichten wieder frei (Wand-iPad läuft tagelang).
- **JAM FM zeigt Interpret und Titel:** Der Stream schickt zuerst nur „JAM FM Berlin“ und erst danach das Lied. Kompass liest jetzt weiter, bis das Lied kommt (die Titelliste der Startseite hinkt ein bis zwei Stunden hinterher und wird nicht mehr genutzt).
- **94,3 rs2: Lied statt Slogan:** rs2 schickt im Stream nur „Berlins beste Musik“. Kompass liest Interpret und Titel jetzt von der Startseite des Senders; der Slogan erscheint nicht mehr als Titel.
- **Musik: „Kurz gemeldet“ läuft mit und nur im Reiter Radio:** Eine Liste, die neueste Meldung oben, höchstens 20 – ältere fallen heraus. Meldungen zum Thema im Radio tragen „Gerade im Radio“ bzw. später „Im Radio um …“. Bei Alben, Interpreten und der Plex-Suche ist die Karte weg.
- **Woche ab heute (je Gerät):** Unter Einstellungen → Anzeige → Kalender lässt sich „Woche beginnt: Heute“ wählen – Woche und 2 Wochen zeigen dann immer ab heute, gedacht fürs Wand-iPad. Standard bleibt Montag; der Stundenplan bleibt Mo–Fr.
- **Gesichter ohne Kürzel:** Wer weder Foto noch Symbol hat, bekommt ein noch freies Tier-Symbol statt der Anfangsbuchstaben; die Auswahl „Aa“ entfällt.
- **Schnellere Prüfungen in GitHub:** Die Browser-Tests laufen in vier statt zwei Teilen gleichzeitig.
- **Radio: Interpret und Titel öfter sichtbar:** Viele Sender schicken am Anfang des Streams leere Angaben und den Titel erst Sekunden später – Kompass hat bisher nach der ersten leeren Angabe aufgegeben. Die Titelseite von radioeins folgt jetzt auch Weiterleitungen.
- **iPhone: Kalender-Kopfzeile in einer Zeile:** Zeitraum, Pfeile, Personen und Suche stehen nebeneinander; der erste Termin rückt rund 85 Pixel höher. Der Zeitraum ist zugleich der Knopf für die Ansicht (Tag, Woche, 2 Wochen, Monat) und „Heute“ – er leuchtet in Messing, wenn man woanders hingeblättert hat. Die Personen-Auswahl öffnet sich hinter einem Knopf. Die Uhrzeit steht am iPhone ohnehin in der Statusleiste.
- **Zustand zeigt die Größe der Datenbank:** Unter Einstellungen → Verwaltung → Zustand steht, wie groß die Datenbank ist, welche Teile am meisten Platz brauchen (mit Anzahl) und wie viel Platz Sicherungen und Kartenbilder belegen.
- **Nummern – Notfall-Emojis ohne Hintergrund:** Die Emojis der Notfall-Kacheln stehen frei, ohne die rötliche Kachel dahinter; Größe und Platz bleiben gleich. Ein Zusatz zu den Sprechzeiten („Ausschließlich Terminsprechstunde“) steht jetzt direkt hinter der Uhrzeit statt in eigener Zeile.
- **Man sieht überall, dass es weitergeht:** Liegt in einer Fläche noch etwas unter oder neben dem sichtbaren Teil (Aufgaben-Spalten, Einstellungen, Reiter am iPhone, Listen, Musik …), blendet der Rand weich aus, und ein kleiner Pfeil zeigt nach unten bzw. rechts. Nach dem Scrollen blendet auch oben bzw. links aus. Funktioniert jetzt auch am Wand-iPad mit iPadOS 16, wo die Reiter vorher hart abgeschnitten waren.
- **radioeins zeigt Interpret und Titel:** Kompass liest das laufende Lied bei radioeins jetzt von der Titelseite des Senders (im Stream steht es dort nicht zuverlässig). Die anderen Sender zeigen wie bisher, was sie im Stream mitschicken.
- **Nummern – weniger Reiter, Emojis bei Notfall:** Die Kategorien „Verein“ und „Haus“ entfallen; ihre Einträge stehen jetzt unter „Weitere“ (Datenstand 65). Die Notfall-Kacheln zeigen wieder Emojis (Polizei 🚓, Feuerwehr 🚒, Apotheke 💊) in gleicher Größe, sonst bleiben die Strich-Symbole.
- **Musik: „Kurz gemeldet“ beim Inforadio:** Läuft rbb24 Inforadio, stehen rechts unter den Sendern (am iPhone unter dem Regal) Meldungen zum Thema, das der Sender gerade nennt, darunter die neuesten Meldungen – Überschrift und Kurztext von rbb24 und tagesschau, ohne Link nach außen. Wechselt das Thema, kommt die Liste sofort neu. Neue Route `GET /home/news/:id`.
- **Musik öffnet schneller:** Radio steht sofort da, Alben und Interpreten lädt Kompass im Hintergrund vor. Der Kompass-Rechner hält die Plex-Listen und die ersten Cover schon bereit, bevor jemand „Musik“ öffnet.
- **Musik: Alben „Neueste“ zuerst:** Im Reiter Alben stehen anfangs die zuletzt zu Plex hinzugefügten oben; „A–Z“ sortiert nach Titel. Der Reiter „Listen“ (Wiedergabelisten) ist weg.
- **Musik: Cover laden nicht mehr jedes Mal:** Cover und Interpretenbilder legt der Kompass-Rechner einmal ab, und die Geräte behalten sie. Vorher hat Kompass den Geräten das Zwischenspeichern versehentlich verboten – das betraf auch Familienfotos, Personenbilder, Kartenausschnitte und Senderlogos.
- **Musik: gewählter Sender mit einem Ring statt zwei** und ohne abgeschnittenen Rand; das große Senderlogo links ist schärfer (Kompass holt ein größeres Logo und bläst kleine nicht mehr auf).
- **Plex-Schlüssel: klarere Anleitung:** In den Einstellungen steht jetzt Schritt für Schritt, wo der Plex-Schlüssel zu finden ist – bei einem Lied, nicht beim Album.
- **Einrichtung mit Profil:** Bei der Ersteinrichtung fragt Kompass „Wofür nutzt ihr Kompass?“ – „Nur Kalender“, „Kleinkind“ oder „Schulkind“ – und schaltet nur die passenden Bereiche an. Alles bleibt unter Einstellungen → Funktionen änderbar.
- **Zustand zeigt die Nutzung der Bereiche:** Unter Einstellungen → Verwaltung → Zustand steht für Einkaufsliste, Stundenplan, Wichtige Nummern und Urlaubsansicht, wann sie zuletzt benutzt wurden und in wie vielen Tagen Kompass sie ohne Benutzung ausblendet (Messing in der letzten Woche).
- **Hinweis, wenn Kompass etwas ausgeblendet hat:** Hat Kompass einen Bereich von selbst ausgeblendet (vier Wochen nicht benutzt), sehen Eltern oben einen Hinweis mit „Wieder einschalten“ – zwei Wochen lang oder bis sie ihn mit „×“ wegtippen (je Gerät).
- **Zustand zeigt mehr:** Unter Einstellungen → Verwaltung → Zustand steht jetzt, wann Kalender-Abgleich, Erinnerungsprüfung, Feiertage/Ferien und Cookidoo zuletzt geklappt haben (Messing, wenn es zu lange her ist). Je Gerät steht dabei, ob Kompass als App vom Home-Bildschirm oder im Browser läuft und ob Erinnerungen an sind – so sieht man sofort, warum ein Handy keine Nachrichten bekommt.
- **Plus-Menü mit den Symbolen der Leiste:** „Termin“ zeigt das Kalender-Symbol, „To-Do“ das Symbol von „Listen“, „Aufgabe“ und „Nummer“ wie bisher das ihres Bereichs. „Einkauf“ behält als Ausnahme den Korb.
- **Musik: mehr Cover auf einen Blick:** Am iPad stehen im Regal jetzt mindestens 12 Cover gleichzeitig (6 nebeneinander, 3 Reihen ganz sichtbar), Titel darunter etwas kleiner.
- **Schmalere Datumszeile:** Am iPad steht das Datum unter dem Titel jetzt dicht darunter (Aufgaben, Listen, Urlaub, Nummern, HomeKit). Der Inhalt beginnt dadurch rund 30 Pixel höher.
- **Wichtige Nummern mit Strich-Symbolen statt Emojis:** Jede Kategorie hat ein ruhiges Symbol in ihrer Farbe, und es steht nur einmal an der Überschrift (mit Anzahl) statt in jeder Zeile. Sechsmal das gleiche Arzt-Emoji untereinander gibt es nicht mehr. Notfall-Kacheln zeigen ein eigenes Symbol (Polizei, Feuerwehr, Giftnotruf, Apotheke …), der Titel der Details keins mehr, darunter steht die Kategorie. Die Emoji-Wahl im Formular entfällt, ein früher gewähltes Emoji bleibt gespeichert, wird aber nicht mehr gezeigt. Platz für bis zu 150 Nummern (bisher 60). Alle Kategorien stehen immer als Reiter da (Gesundheit, Schule & Kita, Verein, Ämter, Haus, Weitere), auch wenn noch nichts darin ist; wer in einem Reiter über das Plus → „Nummer“ einträgt, bekommt diese Kategorie vorgewählt.
- **Aus „HomeKit“ wird „Musik“, mit Plex und einem Player für alles:** Der Bereich heißt jetzt überall „Musik“ (Leiste, Einstellungen → Funktionen) und ist eine kleine Musikanlage. Am iPad links die Bühne mit großem Cover, Quelle („Radio“ oder „Plex“), Zurück/Abspielen/Weiter/Stopp, Lautstärke und AirPlay, der Hintergrund nimmt leicht die Farbe des Covers an; rechts das Regal mit Radio, Alben, Interpreten, Wiedergabelisten und Suche. Am iPhone Regal oben, Player-Leiste unten (aufklappbar). Die Musik kommt vom eigenen Plex-Server, Kompass spielt sie selbst – Plexamp braucht es nicht. Verbinden unter Einstellungen → Funktionen → Plex mit Adresse und Plex-Schlüssel (verschlüsselt auf dem Kompass-Rechner, geht nie an die Geräte). Titel laufen von selbst weiter, Sperrbildschirm zeigt Titel und Cover. Neue Routen `GET/DELETE /plex`, `POST /plex/connect`, `GET /home/plex…` (Kacheln, Öffnen, Suche, Cover, Musik). Datenstand 64.
- **Nummern – Hängen am Wand-iPad entschärft:** Nach dem Antippen einer Notfall-Kachel blieben deren Details beim Wechsel des Reiters rechts stehen, auch unter „Ämter“ oder „Gesundheit“. Jetzt setzt ein Reiterwechsel die Auswahl zurück; rechts steht nur, was zum Reiter passt (sonst ein Hinweis). Dazu sind Layout-Teile, mit denen Safari 16 bei großen Umbauten der Seite kämpft, vereinfacht: rechte Spalte nicht mehr „klebend“, keine automatische Silbentrennung in der Liste, feste Spaltenbreite statt `min()`.
- **Plus-Menü wie die Leiste:** Die Einträge unter „Neu“ stehen in derselben Reihenfolge wie die Bereiche in der Leiste (Einstellungen → Funktionen). „Nummer“ gibt es für Eltern jetzt überall, nicht nur unter „Nummern“ – es wechselt dorthin und öffnet das Formular.
- **Apotheken-Notdienst steht jetzt fest unter Notfall:** Seit Vorschläge nur noch bei leerer Liste erscheinen, kam der neue Vorschlag bei Familien mit schon eingetragenen Nummern nie an. Beim Update trägt Kompass ihn dort einmalig ein (mit Link zur Notdienstsuche), außer er ist schon da; löschen lässt er sich wie jede Nummer. Datenstand 63.
- **Rücksicherung üben – kein falscher Löschhinweis mehr:** Gab man beim Zurückspielen `DATA_DIR` ausdrücklich mit dem echten Datenordner an, hielt das Werkzeug das für eine Übung und schlug am Ende `rm -rf` für genau diesen Ordner vor. Jetzt gilt nur ein Ordner als Übung, der nicht der des Dienstes (`DATA_DIR` aus `.env`, sonst `./data`) ist.
- **Bedienung im Alltag (UX-Review Dez. 2026):**
  - **Gleich lostippen:** Bei „Neuer Termin“, „Neue Aufgabe“, „Neues To-Do“ und „Nummer eintragen“ steht der Cursor sofort im Titel. Vorher lag er auf dem Schließen-Knopf, weil das Fenster den Fokus nach dem Öffnen auf den ersten Knopf setzte.
  - **Suche am iPhone:** Das Fenster passt auf den Bildschirm (der ×-Knopf war abgeschnitten) und steht oben, damit die Treffer nicht unter der Tastatur liegen.
  - **„Ohne Stern weiterführen“** erscheint nur noch für Kinder und „Alle“, nicht bei Aufgaben der Eltern (die geben ohnehin keine Sterne).
  - **iPhone-Liste:** „Vergangene Termine abblenden“ (Einstellungen → Kalender) gilt jetzt auch in der Tagesliste am iPhone, nicht nur im Raster.
  - **Listen am iPhone:** Die Einkaufsliste steht oben, vor den To-Dos – im Laden ohne Scrollen. Am iPad bleibt die Reihenfolge.
- **Formstil feiner abgestimmt:** Aufgaben-Karten haben eine deutlichere Kante (hell und dunkel gut sichtbar). Kleine Plaketten wie „Alle Geräte“ oder „Brückentag“ sind jetzt rund wie die Rollen-Plakette. Eingabefelder sind überall eckig, auch „+ Aufgabe“ – nur die Suche bleibt rund.
- **Formstil nachgezogen:** Die Ein/Aus-Schalter (z. B. „Ganztägig“, Einstellungen) waren nach dem neuen Formstil eckige Kästen mit runder Kugel – jetzt wieder runde Schalter. Auch „↑ früher“ in der Woche und die Kalender-Wahl im Termin sind jetzt Pillen wie alle anderen Knöpfe.
- **Neuer Formstil „Kreis & Kante“:** Kompass wirkt sachlicher und erwachsener. Inhalte wie Karten, Termine, Aufgaben und Spalten haben fast eckige Kanten und statt Schatten eine feine Linie; alles, was man antippt (Knöpfe, Reiter, Ansicht wählen, Suche, Symbol-Knöpfe), ist eine Pille oder ein Kreis, Personen und Haken bleiben rund. Die Schrift bleibt Nunito (die kurz eingeführte Inter ist wieder entfernt). „Mein Tag“ der Kinder bleibt bewusst verspielt mit weichen Ecken.
- **„Cookidoo-Sync“ beim Einkauf:** Ist die Einkaufsliste mit Cookidoo verbunden, steht neben „x offen“ ein grünes Abgleich-Symbol mit „Cookidoo-Sync“ – für alle, auch am Wand-iPad. Ist die Anmeldung abgelaufen oder klappt der Abgleich seit 30 Minuten nicht, steht dort in Messing „Cookidoo-Sync unterbrochen“ (beheben unter Einstellungen → Funktionen). Neue Route `GET /cookidoo/badge` liefert nur den Zustand, ohne Konto und Fehlertext.
- **Wichtige Nummern für viele Einträge neu aufgebaut:** Notfallnummern stehen oben als Kacheln und bleiben immer sichtbar. Darunter wählt man die Kategorie über Reiter mit Anzahl (Alle, Gesundheit, Schule & Kita, Verein, Ämter, Haus, Weitere – nur belegte), ab acht Einträgen gibt es oben in der Liste eine Suche (Name, Notiz, Adresse, Nummer). Neue Kategorien „Verein & Freizeit“ (z. B. Trainer, Musikschule), „Ämter & Behörden“ (z. B. Bürgeramt) und „Haus & Handwerk“ (z. B. Schlüsseldienst) mit passenden Symbolen ⚽ 🎵 🏛️ 🔧; „Ärzte“ heißt jetzt „Gesundheit“. Im Formular wählt man die Kategorie über Knöpfe. Neue Nummern trägt man über das Plus unten → „Nummer“ ein, eine Vorschlagsleiste gibt es nur noch, solange keine Nummer eingetragen ist. Notfall-Kacheln flacher, Liste links etwas breiter. Am iPhone stehen die Notfall-Kacheln zu zweit, die Reiter in einer Zeile zum Wischen.
- **Apotheken-Notdienst in Wichtigen Nummern:** Neuer Vorschlag „Apotheken-Notdienst“ (0800 00 22833, vom Handy 22833) unter Notfall. In den Details steht der Link zur offiziellen Notdienstsuche auf aponet.de, die die gerade geöffneten Apotheken in der Nähe mit Adresse und Zeiten zeigt. Die Daten selbst gibt die Apothekerkammer nur gegen Lizenz heraus, darum ruft Kompass sie nicht selbst ab.
- **Kalender lässt sich nicht mehr seitlich verschieben:** Wischen blättert weiter zur nächsten oder vorigen Woche, der Inhalt rutscht dabei aber nicht mehr mit dem Finger zur Seite und bleibt nicht mehr versetzt stehen. Auf dem iPhone war die Tagesliste außerdem ein paar Pixel breiter als der Bildschirm und ließ sich seitlich schieben.
- **Zurückspielen üben, ohne Kompass anzuhalten:** `DATA_DIR=./data-uebung npm run restore -- <datei>` spielt eine Sicherung echt in einen eigenen Ordner zurück, während Kompass weiterläuft. Fehlt `BACKUP_PASSWORD` in `.env` (z. B. am Mac), fragt das Werkzeug verdeckt danach. Gesperrt ist nur noch der Ordner, auf dem Kompass gerade läuft (dieselbe Sperre wie beim Dienst statt „antwortet jemand am Port?“); solange das Werkzeug arbeitet, kann dort auch kein Kompass starten. Gilt ebenso für `npm run reset-password`. Anleitung: `docs/SETUP-Linux.md`, „Zurückspielen üben“. Der Smoke-Test in `npm run check` spielt die Rücksicherung jetzt jedes Mal echt durch: sichern, Kompass aus, zurückspielen, neu starten, mit dem alten Passwort anmelden.
- **Feinschliff aus der UI-Review (Dez. 2026):**
  - **Woche:** Liegen Termine über dem sichtbaren Teil des Rasters (z. B. 6:30 am Abend), steht oben „↑ 2 früher“. Antippen scrollt nach oben.
  - **Schule am Wochenende:** Samstags und sonntags zeigt der Stundenplan gleich die kommende Woche; „Heute“ führt auch dorthin, zurückblättern geht weiter.
  - **iPhone:** Das Datum in der Kopfzeile steht mittig mit Abstand zu den Pfeilen, die Personen links in ihrer Zeile. Bei Hinweisen in den Einstellungen steht der Knopf unter dem Text. Nummern-Vorschläge wie „116 117“ brechen nicht mehr mitten in der Nummer um.
  - **Monat:** Einzeilig gekürzte Titel ohne Trennstrich („Hausaufg…“ statt „Hausauf-…“).
  - **Stundenplan:** Fächer nie mehr in Koralle – volle Kacheln wirkten rot, und Rot steht nur für Heute/Jetzt. Manche Fächer bekommen dadurch eine andere Farbe.
- **Schnelleres Update:** Gibt es nichts Neues und Kompass läuft, endet `kompass-update` sofort mit „nichts zu tun“, statt alles neu zu installieren, zu bauen und den Dienst neu zu starten. Bleiben die Pakete gleich, entfällt das Neu-Installieren (`npm ci`), nur die Oberfläche wird gebaut. Die lange Dateiliste beim Bauen und der Hinweis auf den Einrichtungscode erscheinen nicht mehr bei jedem Update. Alles trotzdem neu: `kompass-update --neu`.
- **HomeKit, „Läuft gerade“:** Beim Radio stehen Interpret und Titel des laufenden Songs unter dem Sender, wenn der Sender sie mitschickt (der Kompass-Rechner liest sie aus dem Stream). Die kurz eingebaute Karte „Heute“ daneben ist wieder entfernt – für den Platz gibt es später eine neue Idee (`docs/BACKLOG.md`).
- **HomeKit nur noch Radio und AirPlay:** Sonos und Home Connect (Waschmaschine, Trockner) sind wieder entfernt – samt Raumwahl, Haushalt-Karte und Einstellungskarte. Gespeicherte Verbindungen werden beim Update gelöscht. Das Radio spielt weiter auf dem Gerät, in Safari per AirPlay auf Boxen (auch Sonos mit AirPlay 2). Die Zeilen `SONOS_*` und `HOMECONNECT_*` in `.env` werden nicht mehr gebraucht.
- **Verlässlicher Betrieb (Code-Review):**
  - **Zwei Kompass auf denselben Daten:** Der zweite startet nicht mehr. Bisher überschrieben sich zwei Dienste gegenseitig `db.json` (z. B. wenn der alte Mac-Dienst wiederkommt). Eine Sperrdatei `data/.lock` verhindert das. Eine Sperre von einem Absturz wird erkannt und übernommen.
  - **Update übersteht eine abreißende SSH-Verbindung:** Am Linux-Terminal läuft `kompass-update` in einer eigenen Sitzung zu Ende, auch wenn die Verbindung abbricht oder man Strg-C drückt. Das Protokoll steht in `.update/letztes-update.log`.
  - **Erinnerungsprüfung hängt nicht mehr still:** Eine Runde darf höchstens 50 Sekunden dauern, sonst meldet das der Hinweis am Zahnrad. Solange eine Runde noch läuft, startet keine zweite daneben. `/api/health` nennt die letzte geklappte Prüfung (`remindersAt`).
  - **Schulferien bleiben bei einer Störung:** Liefert OpenHolidays für ein Land gar nichts, bleibt der bisherige Stand stehen und die Störung wird gemeldet, statt dass alle Ferien still verschwinden.
  - **Kaputte Termine in Kalender-Links:** Der Grund steht jetzt einmal je Abruf im Protokoll.
  - **Ohne `.env` nur am Rechner selbst erreichbar:** Fehlt `HOST`, lauscht Kompass nur auf diesem Rechner statt im ganzen Netz. `.env.example` und Docker setzen die Adresse weiter ausdrücklich.
  - **Kartenbilder fair verteilt:** Ein Login darf höchstens 40 der 120 neuen Kartenbilder pro Stunde holen.
  - **Fotos hochladen am Wand-iPad:** Ist der Eltern-Modus abgelaufen, fragt Kompass nach der PIN, statt einen Fehler zu zeigen.
  - **Kalender fehlt gleich nach einem Neustart:** Lädt ein Kalender nach dem Start gar nicht, erscheint der Hinweis am Zahnrad sofort. Bisher galt noch der Zeitpunkt „zuletzt geladen“ von vor dem Neustart, und der Kalender fehlte bis zu zwei Stunden unbemerkt.
  - **Sicherung mit vielen Fotos:** Die Sicherung am zweiten Ort wird Stück für Stück geschrieben (ein Foto nach dem anderen), statt alles auf einmal in den Speicher zu laden. Das Dateiformat bleibt gleich.
  - **Wochenansicht an den Tagen der Zeitumstellung:** Das Raster beginnt wieder an der richtigen Stunde (lag eine Stunde daneben).
- **Cookidoo, sicherer abgleichen:** „Neu verbinden“ nach abgelaufener Anmeldung legte jeden Eintrag der Einkaufsliste ein zweites Mal an – jetzt bleiben Einträge und Verknüpfungen beim gleichen Konto erhalten (bei einem anderen Konto wird nach Namen neu verknüpft). Ist die Anmeldung abgelaufen oder klappt der Abgleich 30 Minuten nicht, steht das als Hinweis am Zahnrad mit Weg zu „Funktionen“. Liefert Cookidoo einen Eintrag in unbekannter Form, stoppt der Abgleich mit Fehler, statt die Einträge in Kompass zu löschen. Neue Einträge werden über ihren Namen zugeordnet statt über die Reihenfolge der Antwort. `db.json` wird nur noch geschrieben, wenn sich beim Abgleich etwas geändert hat.
- **Einkaufsliste mit Cookidoo abgleichen:** Unter Einstellungen → Funktionen gibt es (bei eingeschalteter Einkaufsliste) die Karte „Cookidoo“. Nach dem Verbinden mit dem Cookidoo-Konto gleicht sich die Einkaufsliste in beide Richtungen ab, jede Minute und kurz nach jeder Änderung in Kompass: Eintragen, Abhaken, Umbenennen und Löschen. Zutaten aus Rezepten erscheinen mit Menge („Mehl (200 g)“); löscht man eine in Kompass, wird sie in Cookidoo als „habe ich“ abgehakt. Das Passwort geht nur beim Verbinden an Vorwerk und wird nicht gespeichert. Vorwerk bietet keine offizielle Schnittstelle: Kompass meldet sich so an wie die Cookidoo-App. Ändert Vorwerk etwas, steht der Fehler in der Karte.
- **Kalender, ein gemeinsamer Teil für Links und Konten:** Status und letzter guter Stand der Kalenderquellen stehen jetzt an einer Stelle (`server/sourceStatus.ts`) statt doppelt. Dabei behoben: Fiel ein verbundenes Konto aus und war ein längerer Zeitraum gefragt als der letzte Stand (z. B. ein Jahr), fehlten dessen übrige Termine still. Jetzt gilt der Kalender dort als „nicht geladen“, wie bei Kalender-Links.
- **Neue Einrichtung ohne falsche Kinder:** Die drei vorläufigen Personen („Nutzer 1“ bis „Nutzer 3“) zählen nicht mehr als Kinder, solange niemand sie bearbeitet hat und kein Eltern-Login mit einer Person verknüpft ist. So erscheinen bei einer frischen Einrichtung kein „Mein Tag“, keine Sterne und keine Kinder-Erinnerungen für Platzhalter. Bestehende Familien ändert das nicht.
- **Funktionen frei sortieren:** Unter Einstellungen → Funktionen hat jeder Bereich (Stundenplan, Aufgaben, Listen, Urlaub, Nummern, HomeKit) Pfeile nach oben und unten. Die Reihenfolge dort ist die Reihenfolge der Leiste am iPad und am iPhone (dort die ersten vier unten, der Rest unter „Mehr“) und gilt für die ganze Familie. Der Kalender steht fest ganz oben und lässt sich weiter nicht abschalten.
- **Nummern, Wochenende vereinfacht:** Samstag und Sonntag stehen nicht mehr in den Sprechzeiten (auch nicht „Sonntag geschlossen“), und im Formular fehlen sie. Am Wochenende zeigt die Liste bei allen Praxen „geschlossen“. Notrufnummern und Einträge ohne Sprechzeiten (z. B. Bereitschaftsdienst) bekommen weiter keinen Stand.
- **Behoben, Update nach Bauen von Hand:** Lagen in `dist/` oder `node_modules/` Dateien, die root gehören (z. B. nach einem Bau von Hand als root), scheiterte `kompass-update` mit „keine Berechtigung“. Gehört ein Ordner ganz root, übernimmt der Bau-Nutzer ihn; sind die Besitzer gemischt, wird er neu angelegt.
- **Behoben, Update auf dem Linux-Server:** Seit dem Bauen ohne root-Rechte scheiterte `kompass-update` beim Bauen der Oberfläche, weil Vite die Datei `.env` lesen wollte, die der Bau-Nutzer nicht lesen darf. Vite liest `.env` jetzt gar nicht mehr (die Oberfläche braucht nichts daraus). Außerdem nimmt der Rückweg eines gescheiterten Updates jetzt die schon gebaute Oberfläche der vorherigen Version, statt sie neu zu bauen – so bleibt Kompass auch dann an, wenn das Bauen selbst nicht klappt.
- **Abendmodus lesbar:** Im hellen Design ist der warme Schleier halb so stark und Nebentexte werden abends etwas dunkler – alles bleibt bei mindestens 4,5:1. Im dunklen Design gibt es keinen Schleier mehr (es ist ab 20 Uhr ohnehin gedämpft; der Schleier drückte Grautext auf 3,7:1).
- **Erinnerungen enden nicht mehr unbemerkt:** Läuft die Anmeldung auf einem Handy bald ab (Verwalter nach 30, Eltern nach 90 Tagen ohne Öffnen), kommt 7 Tage und 1 Tag vorher um 18 Uhr eine Nachricht an dieses Handy: „Bitte Kompass einmal öffnen“. Einmal öffnen genügt. Ist sie doch abgelaufen, sehen die Eltern am Zahnrad „Erinnerungen auf … beendet“, bis das Handy wieder angemeldet ist.
- **Feinschliff aus dem Design-Review:** Im Monat trennt ein Titel mit Symbol vorn wieder richtig („🛒 Wochen-einkauf“ statt „Wochenein / kauf“). Kleine Gesichter neben einem Namen (Listen, iPhone-Terminliste) zeigen nur noch Farbe bzw. Foto statt winziger Kürzel. „Mein Tag“ sagt „Noch 3 Aufgaben“ statt „Noch 3 von 5“. Am iPhone und schmalen iPad steht der Zeitraum im selben Monat kürzer („7.–13.12.“), mit mehr Luft neben den Pfeilen. In den Einstellungen ist das Zahnrad als gewählt markiert, die Datumszeile entfällt dort.
- **Behoben, Sicherung am zweiten Ort auf dem Linux-Server:** Die verschlüsselten Dateien ließen sich nicht abholen – nur der Dienst konnte sie lesen, der in der Anleitung genannte Nutzer `sicherung` nicht. Jetzt darf die Gruppe `kompass-sicherung` den Ordner lesen (`npm run service:install` richtet das ein; schon vorhandene Dateien folgen, sobald die Sicherung sie neu schreibt), und `docs/SETUP-Linux.md` zeigt das Abholen Schritt für Schritt, auf reines Lesen beschränkt.
- **HomeKit-Einstellungen aufgeräumt:** Ist Sonos oder Home Connect auf dem Kompass-Rechner noch nicht eingerichtet, steht statt des grauen „Verbinden“-Knopfs „Anleitung“. Er öffnet den passenden Abschnitt der Einrichtung.
- **„Home“ heißt jetzt „HomeKit“:** In der Leiste, der Kopfzeile und den Einstellungen, mit neuem Symbol (Haus mit Funkwellen). Funktion und Einstellungen bleiben gleich.
- **HomeKit, schönere Senderknöpfe:** Das Logo füllt den runden Knopf in seiner eigenen Farbe aus (z. B. rbb24 ganz in Blau, radioeins in Dunkelgrau). Breite Logos stehen auf ihrer Hintergrundfarbe. Eine feine Linie und ein leichter Schatten zeigen, dass man die Knöpfe antippen kann.
- **Behoben, Home: doppelter Ring am Sender:** Der gewählte Sender hatte einen zweiten, verrutschten Ring. Der Knopf ist jetzt genau so groß wie das Logo, also gibt es nur noch einen runden Ring. Der Link im Hinweis hat die Farbe der App.
- **Behoben, Home: Radio startete nicht, AirPlay fehlte:** Die Sicherheitsregeln der App ließen keine Sender-Streams zu, deshalb blieb jeder Sender stumm. Jetzt spielt das Radio. Der Knopf „AirPlay“ steht in Safari jetzt immer oben in der Musik-Karte, wenn das Radio auf diesem Gerät läuft (Safari meldete die gefundenen Boxen nicht zuverlässig). Der Hinweis für Eltern behauptet nicht mehr, dass Radio läuft, und führt per Link direkt zur Karte „Home“ in den Einstellungen.
- **Home, Radio über AirPlay:** Läuft das Radio auf „Dieses Gerät“ und sind AirPlay-Boxen in der Nähe (auch Sonos mit AirPlay 2), zeigt die Musik-Karte oben rechts „AirPlay“. Antippen öffnet die gewohnte Apple-Auswahl der Boxen. Gilt je Gerät und nur in Safari (iPad, iPhone, Mac).
- **Neuer Bereich „Home“** (Einstellungen → Funktionen, anfangs aus): Musik-Karte mit Pause, Weiter, Stopp und Lautstärke für Sonos-Räume und für Radio auf dem Gerät selbst, runde Senderknöpfe für rbb24 Inforadio, radioeins, JAM FM und 94,3 rs2 (Logos holt der Kompass-Rechner von den Sendern). Waschmaschine und Trockner über Home Connect mit Restzeit, „fertig um“ und Fortschritt, live. Sonos und Home Connect verbinden Eltern unter Einstellungen → Funktionen → Home (einmalig Entwicklerzugänge einrichten, `docs/HOME.md`).
- **Server, Update ohne root-Rechte beim Bauen:** `kompass-update` installiert die Pakete und baut die Oberfläche jetzt als eigener Nutzer `kompass-bau` ohne Rechte (`scripts/build.sh`, legt ihn beim ersten Mal selbst an). Ein manipuliertes Bau-Werkzeug aus npm könnte so nicht mehr den ganzen Server übernehmen. Nur der Neustart des Dienstes läuft weiter als root.
- **Monat, ein Eintrag mehr:** „+N“ steht jetzt immer neben der Tageszahl statt in einer eigenen Zeile unter den Einträgen. Volle Kacheln zeigen dadurch meist einen Termin mehr. Am schmalen iPad (hochkant) steht in solchen Kacheln nur die Wochennummer statt „KW 51“.
- **Monat, Koffer auch bei eintägigen Dienstreisen:** Eine ganztägige Dienstreise an einem Tag zeigte im Monat keinen Koffer (nur die mehrtägigen Balken hatten ihn). Der Koffer steht jetzt bei der Uhrzeit, so bleibt der Titel auch in schmalen Kacheln lesbar.
- **Vorlesestimme Eva auf dem weitergeführten Piper:** Das bisherige Piper-Projekt ist eingestellt; Kompass nutzt jetzt die Nachfolge OHF-Voice/piper1-gpl (1.9.1). Gleiche Stimme, gleiche Geschwindigkeit. Auf dem Server einmalig `apt-get install -y python3-venv`, dann `kompass-update`. Bis die neue Fassung eingerichtet ist, liest die alte weiter.
- **Einstellungen neu geordnet:** Der Reiter „Allgemein“ heißt jetzt **„Funktionen“** und enthält nur noch, was es in Kompass gibt (Aufgaben, Listen, Einkauf, Stundenplan, Nummern, Urlaub) und das Wetter. Der **Familienname** steht jetzt unter „Familie“. **„Konto“** (Profil, Handy, Erinnerungen, Passwort, Geräte) ist auch beim Verwalter immer da; „Erweitert“ blendet nur noch die **Verwaltung** ein. Geöffnet wird zuerst „Anzeige“, dort stehen oben alle Hinweise, was gerade nicht klappt.
- **Familienfotos im Ruhemodus:** Unter Einstellungen → Anzeige → Nachts gibt es den Schalter „Familienfotos“ (für alle Geräte, anfangs aus). Ist er an, laden Eltern direkt darunter eigene Fotos hoch (höchstens 40, in der App verkleinert, sie bleiben auf dem Kompass-Rechner und sind in den Sicherungen). In der ersten Stunde der Ruhezeit (z. B. 22–23 Uhr) zeigt das Wand-iPad dann statt der großen Uhr eine ruhige Diashow, jedes Foto eine Minute, gedimmt, mit kleiner Uhr und dem nächsten Termin. Danach wird es wie bisher dunkel.
- **Neue Vorlesestimme:** „Mein Tag“ liest jetzt mit der Stimme **Eva** vor (freie Sprachausgabe Piper, läuft auf dem Kompass-Rechner, ohne Internet) statt der oft blechernen Gerätestimme. Klappt Eva nicht, liest wie bisher die Gerätestimme. Sätze werden gespeichert und kommen beim zweiten Mal sofort. Eva richtet `kompass-update` selbst ein.
- **Behoben, Nummern am iPhone:** Bei zwei Zeiten am Tag und langem Zusatz („Ausschließlich Terminsprechstunde“) war das Fenster breiter als der Bildschirm, der Schließen-Knopf abgeschnitten. Zeiten brechen jetzt am „&“ um, der Zusatz steht in eigener Zeile statt hinter „·“, die Tagesspalte ist am iPhone schmaler. Der Schließen-Knopf behält in allen Fenstern seine volle Größe.
- **Nummern, breitere Liste:** Links ist auf großen Bildschirmen mehr Platz (bis 420 px), damit „Hausarztpraxis“ und „geschlossen“ bzw. „bis 11:30 offen“ in eine Zeile passen. Der heutige Tag in den Sprechzeiten ist jetzt sanft grün hinterlegt.
- **Nummern auf schmaleren iPads:** Die Ansicht ließ sich seitlich schieben, links war die Liste abgeschnitten. Telefon, Adresse und Webseite stehen jetzt unter den Sprechzeiten, lange Namen trennen sauber und die Nummer rutscht bei Bedarf unter den Namen.
- **Behoben, iPhone-Leiste unten:** Der Abstand zum Home-Balken zählte doppelt. Die Leiste saß dadurch zu hoch, darunter blieb ein heller Streifen, und der runde Neu-Knopf verdeckte „Mehr“. Jetzt reicht die Leiste bis zum unteren Rand, der Knopf liegt darüber.
- **Nummern, Feinschliff:** Links ein kurzer Name („Hausarztpraxis“), rechts auf Wunsch ein ausführlicher (neues Feld „Ausführlicher Name“). Telefon steht rechts über der Adresse im gleichen Stil. Zeiten werden mit „&“ verbunden („8:00–12:00 & 14:00–18:00“), der heutige Tag ist als getönte Zeile sofort zu erkennen.
- **Behoben, Kita-Schließtage:** „Kita geschlossen (Fortbildung)“ (oder mit „Konferenz“, „Tagung“) galt seit den Dienstreisen als Dienstreise – der Schließtag fehlte in „Planen“, und im Kalender stand ein Koffer. Jetzt ist es wieder ein Schließtag.
- **Behoben, Urlaub planen vor dem Schulstart:** Reichen die Sommerferien über die letzte Kita-Schließzeit hinaus, zählen die Tage danach jetzt als Ferien mit Betreuung. Vorher standen sie nirgends.
- **Dienstreisen:** Der Hinweis am Vorabend lässt sich je Login abschalten (Einstellungen → Erinnerungen → „Dienstreisen“). Er kommt nur noch, wenn ein Elternteil morgen wegfährt, der heute noch da ist, und nennt die Reise, die morgen beginnt. Besteck statt Koffer nur noch bei „…essen“ wie „Arbeitsessen“, nicht bei der Stadt Essen.
- **Kleinigkeiten aus dem Review:** Sind die Listen aus, schaltet sich die Einkaufsliste nicht mehr nach vier Wochen still mit ab. „Urlaub → Jahr“ lädt kein zusätzliches Jahr an Terminen mehr (nur „Planen“ braucht es). Nummern: Sprechzeiten am selben Tag dürfen sich nicht überschneiden; die frühere Zuordnung „Für wen?“ wird beim nächsten Speichern geleert statt unsichtbar behalten.
- **Aufgaben und Listen abschaltbar:** Unter Einstellungen → Allgemein → Funktionen lassen sich jetzt auch „Aufgaben“ und „Listen“ ausschalten (anfangs an). Ausgeschaltetes verschwindet aus der Leiste, aus „Neu“ und der Suche und erinnert nicht mehr; die Einträge bleiben gespeichert. Ohne Aufgaben gibt es auch keinen Reiter „Aufgaben“ und kein „Mein Tag“; die Einkaufsliste gehört zu den Listen. Nur der Kalender ist immer an.
- **Test behoben:** Ein Erinnerungs-Test schlug an Tagen fehl, an denen sein Zeitfenster auf Sonntag 18 Uhr fiel (Wochenvorschau kam als zweite Nachricht dazu).
- **Nummern als Liste mit Details:** Links stehen Notfall (Polizei oben, darunter „Feuerwehr & Notarzt“, jeweils mit Nummer), Ärzte und Schule & Kita. Bei eingetragenen Sprechzeiten zeigt jeder Eintrag „bis 11:30 offen“, „ab 14:00 offen“ oder „geschlossen“, ein Pfeil weist auf Details hin. Rechts (am iPhone im Fenster) stehen Nummer mit Hörer-Symbol, Sprechzeiten je Wochentag (heute farbig hervorgehoben), Telefonsprechstunde, Hinweise, Adresse, Webseite und Notiz. Sprechzeiten werden jetzt je Wochentag eingetragen (bis zu zwei Zeiten und ein Zusatz wie „nur Termin“, „Montag für Di–Fr übernehmen“). Der bisherige Freitext bleibt als „Hinweise“. „Für wen?“ entfällt. Der frühere 112-Vorschlag heißt jetzt „Feuerwehr & Notarzt“. Polizei (110) und Feuerwehr & Notarzt (112) zeigen rechts die 5 W-Fragen für den Notruf.
- **Dunkles Design – Termine in klaren Farben:** Termine sind nachts nur noch leicht getönt, der Titel steht in der Farbe der Person. Gelb und Orange wurden als Fläche vorher oliv und braun.
- **Schrift:** Kleinste Schrift (12 px) nur noch dort, wo der Platz wirklich knapp ist (Kalender-Raster, Jahreskalender, Plaketten). In der Urlaubsplanung (Legende, Hinweise, Reisen, Seitenleiste), bei „Später“-Routinen, Belohnungen und „nur lesen“ jetzt 14 px. Eine feste Liste im Test verhindert, dass 12 px sich wieder ausbreitet.
- **Schrift, feste Stufen:** Zeilenhöhe (eng, knapp, Fließtext) und Buchstabenabstand (eng, weit, Großbuchstaben) kommen aus je drei Stufen statt zwölf bzw. elf Einzelwerten; kaum sichtbar, aber einheitlich.
- **Urlaub planen reicht 13 Monate:** „Planen“ zeigt einen Monat mehr als „Jahr“ (z. B. Dez 2026 – Dez 2027), damit im Dezember auch die Weihnachtsferien des nächsten Jahres dabei sind. Dabei behoben: Über drei Kalenderjahre fehlten ohne geladene Feiertage die Feiertage des mittleren Jahres.
- **Urlaub planen, Kita-Kind:** Alle Schulferien stehen jetzt in „Planen“. Solange das Kind noch in die Kita geht, als flache Karte „Kita offen“ ohne Zählung (Ferien, die eine Schließzeit berühren, fehlen – dort ist die Kita ja zu); erst nach der letzten Kita-Schließzeit mit Betreuung. Vorher fehlten sie, und ob die Herbstferien erschienen, hing davon ab, wie weit man geblättert hatte.
- **Dienstreisen:** Termine mit „Dienstreise“, „Tagung“ (auch „Jahrestagung“), „Kongress“, „Konferenz“, „Fortbildung“, „DGP“, „Arbeitsessen“ oder „dienstlich“ im Titel zeigen im Kalender einen Koffer (Essen: Besteck); mehrtägige Reisen als schräg gestreifter Balken. Ist der andere Elternteil zur selben Zeit dienstlich weg, steht am Termin „… auch weg“. In der Urlaubsplanung zählen Reisetage nicht als betreut (auch nicht bei eingetragenem Urlaub), die Lücke nennt die Reise, und wer verreist ist, lässt sich dort nicht eintragen. Neu: Karte „Beide unterwegs“ (beide Eltern gleichzeitig weg, auch wenn die Kita offen ist) und rechts die Liste „Unterwegs“. Am Vorabend um 18 Uhr kommt eine Erinnerung an den Elternteil, der da bleibt („Morgen bist du allein“), bzw. an beide, wenn beide unterwegs sind.
- **Monat:** Uhrzeit in den Einträgen leichter gesetzt (wie vor dem Designsystem ruhiger als der Titel). Passt unter vielen mehrtägigen Balken kein Eintrag mehr, steht „+N“ neben der Tageszahl statt unten abgeschnitten.
- **Woche:** Vergangener Termin über einem anderen ist ganz grau, auch die Uhrzeit. 1-Stunden-Termine zeigen auch bei „Kompakt“ die Uhrzeit über dem Titel.

- **Aus dem Code-Review (12.12.2026):** Fenster stehen am iPad mit iPadOS 16 wieder mittig (eine CSS-Zeile, die Safari erst ab 17.6 kennt, fiel dort weg – ein Test verhindert das künftig). Die Wochenvorschau am Sonntag verspricht keine „ruhige Woche“ mehr, wenn ein Kalender gerade nicht geladen ist, sondern nennt ihn. Ziehen eines Termins macht ältere geladene Monate nicht mehr „frisch“ (wichtig für den Stand ohne Verbindung). Protokoll statt Stille: beendete Erinnerungen eines Geräts, Fehler beim Verbinden eines Kontos, Kartenausfälle und der ursprüngliche Netzfehler eines Kontos stehen jetzt im Server-Protokoll. Kaputte Adressen eines Anbieters gelten nicht mehr als „nicht erreichbar“; ein unbrauchbarer Geräteschlüssel heißt „abgelehnt“. Sicherheit: Outlook-Folgeseiten nur noch bei Microsoft, Fehlertexte der Vorlesestimme nur ins Protokoll, ein fehlerhaftes Zeichen vom CalDAV-Server bricht den Abgleich nicht mehr ab. Scheitert die Sicherung am zweiten Ort beim Schreiben, bleibt keine halbe Zwischendatei liegen. Home: Ist der Zugang zu Home Connect abgelaufen, fragt Kompass erst nach neuem Verbinden wieder an (vorher bei jedem Öffnen); „Home“ ausschalten beendet die Verbindung zu Home Connect sofort; ist das Sonos-Tageskontingent aufgebraucht, steht beim alten Stand „evtl. veraltet“.

## 0.5.0 – 2026-12-10

### Aus dem Audit vor 0.5
- **Sicherung zuverlässiger:** Ist `db.json` defekt, startet Kompass mit der neuesten Sicherung, die es wirklich lesen kann (nicht nur mit der neuesten Datei). Die Tageskopie entsteht vor der ersten Änderung des Tages. Ein Datenexport (JSON) wird beim Zurückspielen als „keine Sicherung“ erkannt; der Knopf heißt jetzt „Daten exportieren (JSON)“. Alle Sicherungs-Hinweise erscheinen am Zahnrad, nicht nur der erste.
- **Erinnerungen trotz fehlendem Kalender:** Fehlt der Stand eines Kalenders, nennt die Erinnerungsprüfung ihn, statt still Erinnerungen auszulassen. Gekürzte Antworten von Google/Outlook (Seitengrenze) und fehlerhafte iCloud-Termine erscheinen als Hinweis am Kalender.
- **Karte im Termin:** höchstens 120 Kartenkacheln je Stunde (Rücksicht auf OpenStreetMap), danach das zuletzt geladene Bild.
- **Urlaub/Kita besser erkannt:** „Kita zu“, „Krippe geschlossen“, „Hort“ zählen als Schließtag; „Schulfrei-Eintritt“, „Parkplatz zu“ o. Ä. nicht mehr.
- **Betrieb:** Browser-Tests laufen auch für Pull Requests; `main` bricht keine Prüfläufe mehr ab. Der Linux-Dienst darf auch in den Sicherungsordner schreiben. Notfall-Kurzanleitung in `docs/SETUP-Linux.md`; ein abgebrochenes Update sagt klar, dass Kompass aus ist und wie es wieder angeht.
- **Oberfläche:** Menüs nutzen das native Popover nur, wenn Safari es samt Position kann (iPadOS 16/17 bekommen die bewährte Rückfallebene). Der „Letzte Stand“ für Ausfälle gilt nur für dieselbe App-Version. Abend-Schleier und laufender Termin „für alle“ im dunklen Design gedämpft. Abgeschaltete Bereiche führen über alte Links in den Kalender. In Aufgaben sagt die Spalte eines Kindes erst „Alles erledigt“, wenn auch die Aufgaben „für alle“ erledigt sind (wie in „Mein Tag“).
- **Repository öffentlich:** Sicherheitslücken privat über GitHub melden (SECURITY.md), Secret scanning an. Jeder Pull Request prüft jetzt alles samt Browser-Tests, auch reine Doku-Änderungen (vorher fehlten dort die Pflichtprüfungen für `main`); ein Push auf einen Zweig ohne PR startet keinen Lauf mehr. Anleitungen holen ohne Deploy-Key bzw. `gh auth login`.

### Geändert
- **Keine Verbindung:** Die Hinweise „Kompass-Rechner nicht erreichbar“, „Keine Verbindung“ und „Server nicht erreichbar“ fragen jetzt „Ist das Gerät online und Tailscale an?“ – unterwegs ist ein ausgeschaltetes Tailscale der häufigste Grund.
- **Kleine Darstellungsfehler (UI-Review):** Im Termin-Formular sitzt der Haken an der gewählten Person kleiner am Rand und verdeckt das Kürzel nicht mehr. „Mein Tag“ am iPhone zeigt „10 ⭐ bis 🥾 Wanderer“ in einer Zeile, und eine Woche ohne Stern zeigt einen blassen Stern statt „☆“. Schmale Termine in der Woche brechen als „11:00“ / „– 15:00“ um, der Strich hängt nicht mehr am Zeilenende. Ein To-Do für mehrere Personen hat seinen Kreis in der Familienfarbe statt in der Farbe der ersten Person.
- **Urlaub → Planen:** Kita-Karten heißen nur „Kita-Schließtag“ (ein Tag) bzw. „Kita-Schließzeit“ (mehrere Tage); unter einer Lücke steht kein „Vorschlag: …“ mehr; links folgen nach der letzten Kita-Schließzeit die Schulferien (Kind kommt in die Schule); Überblick rechts kurz „x von y Schließtagen noch offen“.
- **Urlaub → Planen:** Kopf der Ferienkarte bleibt immer einzeilig. Lange Titel enden mit „…“; ein einzelner Tag zeigt nur ein Datum.
- **Kalenderkopf – Pfeile näher am Zeitraum:** „‹“ und „›“ sitzen jetzt dicht neben dem Datum statt mit fester Luft daneben. Der Zeitraum ist genau so breit wie seine längste mögliche Form, damit „›“ beim Blättern trotzdem an seinem Platz bleibt.
- **Zwei Geräte ändern denselben Termin:** Wer zuletzt speichert (oder zieht), bekommt den Hinweis „Dieser Termin wurde inzwischen auf einem anderen Gerät geändert“, statt die andere Änderung still zu überschreiben; nochmal „Speichern“ ersetzt sie bewusst.
- **Besser erkennbar:** Fokusring in der Leiste in Messing, Ringe offener Aufgaben im hellen Design dunkler (mind. 3:1), ausgeschalteter Schalter mit Rand, gewählter Einstellungs-Reiter für VoiceOver angesagt, „Mein Tag“-Knopf mit kurzem Text und Namen der Person.
- **Ferien-Countdown in „Mein Tag“:** Das Symbol passt zur Jahreszeit – Weihnachts- und Winterferien ❄️, Oster- und Pfingstferien 🌷, Sommerferien 🌞, Herbstferien 🍂.
- **Monat so ruhig wie die Woche:** Termine und mehrtägige Balken getönt mit Farbkante statt voll gefüllt.
- **Symbol im Titel** („🛒 Wocheneinkauf“) bleibt im Monat beim ersten Wort statt allein in der Zeile.
- **VoiceOver im Monat:** Die Kachel ist kein Knopf mehr, in dem weitere Knöpfe stecken. Die Tageszahl öffnet den Tag („Montag, 7. Dezember, Tag öffnen“), die Termine sind einzeln erreichbar. Mit dem Finger bleibt die ganze Kachel antippbar.

### Entfernt
- **Essensplaner:** Bereich „Essen“, sein Schalter unter Einstellungen → Allgemein und die Treffer in der Suche sind weg. Gespeicherte Mahlzeiten werden beim Update gelöscht (die Sicherung „vor-update“ enthält sie noch). Die Einkaufsliste bleibt unverändert.

### Neu
- **Urlaubsansicht in zwei Seiten:** „Jahr“ zeigt alle zwölf Monate auf einen Blick, „Planen“ die Ferien nach Datum. Neu dort: **Ferienbetreuung** – je Schulferien eine Karte mit kleinem Kalender, wer Urlaub hat, welche Tage noch offen sind; jede Lücke lässt sich für ein Elternteil (Vorschlag hervorgehoben) oder gemeinsam eintragen. Rechts Überblick, Brückentage als Vorschlag mit Wochenvorschau, Geburtstage. **Kita statt Schule:** ganztägige Termine „Kita geschlossen“ ersetzen für die Betreuung die Schulferien. Ein ganztägiger Termin „frei“ für eine Person zählt wie Urlaub. Die Urlaubstage je Elternteil sind vorerst ausgeblendet.
- **To-Do für mehrere:** In der To-Do-Liste lässt sich ein Eintrag mehreren Personen geben (bei „Für wen?“ einfach mehrere antippen). Die Zeile zeigt alle Gesichter und Namen, der Personen-Filter und die Erinnerungen berücksichtigen jede davon. Aufgaben mit Sternen bleiben bei einer Person.
- **„Mein Tag“ – „Alles geschafft“ leise:** Beim Abhaken der letzten Aufgabe regnet es nur noch Sterne, das Lob wird nicht mehr laut gesprochen (der Knopf „Vorlesen“ sagt es weiterhin). Mehr Bewegung: Beim Abhaken hüpft das Bild und der Haken springt herein, der Stern oben funkelt ab und zu, das Stufen-Symbol schwebt leicht (alles aus bei „Bewegung reduzieren“).
- **„Mein Tag“ – Expedition quer:** Die Karte ist breiter, der Weg läuft waagrecht und geschwungen zum Wischen; beim Öffnen steht die eigene Station ganz links. Kommende Stationen zeigen ihren festen Wert („ab 30 ⭐“) statt herunterzuzählen. Die Stufen erzählen jetzt einen Weg – an Land (Entdecker bis Gipfelstürmer), auf dem Meer (Kapitän bis Tiefseetaucher), in den Himmel (Sternengucker, Astronaut, Weltraumentdecker); die Sternzahlen der Stufen bleiben gleich, niemand wird zurückgestuft.
- **„Mein Tag“ – Sterne sammeln:** Beim Abhaken fliegt der Stern von der Karte zur Sternzahl oben, die kurz hüpft. Ist die letzte Aufgabe geschafft, regnet es Sterne und Kompass lobt laut (kein Extra-Stern). Die Stufe öffnet beim Antippen die „Expedition“: alle Stufen als Weg mit „Du bist hier“ und „noch N ⭐“; Antippen einer Station liest sie vor. Stufe, Balken und „Diese Woche“ sind größer und aus der Ferne lesbar. Bei „Bewegung reduzieren“ ohne Flug und Regen.
- **„Mein Tag“ – Expedition:** Die Stationen liegen auf einem geschwungenen Weg (bis „Du bist hier“ in der Farbe des Kindes), Symbole lassen sich am iPad nicht mehr herausziehen. Nach dem Schließen hat das Stufen-Feld keinen zweiten dunklen Rahmen mehr.
- **Sterne mit Augenmaß:** Ist eine Aufgabe schon Gewohnheit, lässt sie sich beim Bearbeiten „ohne Stern weiterführen“ (freiwillig, anfangs aus) – sie bleibt in „Mein Tag“, gibt aber keinen Stern mehr. Für ältere Kinder gibt es unter Einstellungen → Kinder ein **Wochenziel** statt einzelner Sterne (z. B. 15 Aufgaben von Montag bis Sonntag), auf Wunsch mit Taschengeld; „Mein Tag“ zeigt dann nur den Weg zum eigenen Ziel, ohne Stufen und Belohnungen. Geschwister werden nie miteinander verglichen.
- **Erinnerung je Termin:** Unter „Mehr“ lässt sich für eigene Termine wählen, wann das Handy erinnert – auch „1 Tag vorher“ oder „Keine“; ganztägige Termine am Vorabend um 18 Uhr, am Vortag um 9 Uhr oder zwei Tage vorher. Ohne Wahl bleibt es wie im Login eingestellt.
- **Ungenutztes verschwindet von selbst:** Einkaufsliste, Stundenplan, Wichtige Nummern und Urlaubsansicht schalten sich aus, wenn sie vier Wochen lang niemand geöffnet hat (Einkaufsliste: nichts eingetragen oder abgehakt; Stundenplan bleibt, solange ein Kind einen hat). Unter Einstellungen → Allgemein → Funktionen steht, was wann ausgeblendet wurde – Einschalten holt es mit allen Daten zurück. Die Frist beginnt mit dem Update.
- **„Mein Tag“ aufgeräumt:** Der Countdown zeigt nur noch „noch 14-mal schlafen“ ohne Mondreihe; erledigte Aufgaben behalten einen dünnen Rand, damit die Felder getrennt bleiben. Auch die Countdown-Karten (Ferien, Geburtstag) und das Feld mit Stufe und Sternen haben jetzt einen leisen Rand in der Farbe des Kindes.
- **Termin mit langer Notiz breiter:** Hat ein Termin aus Google/Outlook/iCloud eine lange Notiz (z. B. Anfahrt und Absage-Link), öffnet sich das Fenster breiter, damit weniger gescrollt werden muss.

### Prüfungen
- **Barrierefreiheit in allen Bereichen:** Die automatische Prüfung deckt jetzt auch Stundenplan, Urlaub, Nummern, „Mein Tag“ und alle wichtigen Fenster ab und schlägt an, sobald ein Knopf oder Feld keinen Namen für VoiceOver hat.

### Geräte
- **Ab iPadOS 16.4:** Kompass läuft wieder auf älteren iPads und iPhones (bisher iPadOS 27). Menüs klappen dort auf statt abzustürzen, Personenfarben werden angenähert, Anfragen brechen sauber ab.

### Optik und Bedienung
- **Holz-Design entfernt:** Es gibt nur noch Hell, Dunkel und Auto. Wer Holz gewählt hatte, bekommt automatisch „Auto“ (tagsüber hell, nachts dunkel) – für die Familie wie für einzelne Geräte.
- **„Mein Tag“ – Haken gut sichtbar:** Der Haken auf erledigten Kärtchen ist jetzt dunkel statt weiß – auch bei Gelb und Grün klar zu erkennen (vorher teils nur 2:1 Kontrast).
- **Designsystem – Bewegung:** Menüs, Fenster, Blättern und Hinweise bewegen sich in drei einheitlichen Tempi (0,15 / 0,2 / 0,4 s) statt sechs. Der Rückgängig-Hinweis gleitet bei „Bewegung reduzieren“ nicht mehr herein. Die Bewegung läuft weich aus (am Wand-iPad ausgewählt).
- **Designsystem – Symbole und Streifen:** Symbole in sechs festen Größen (12, 14, 16, 20, 24, 28 px statt 12 verschiedenen) und einheitlicher Strichstärke. Der Farbstreifen der Person ist an kleinen Kärtchen (Woche, Monat) 4 px, an großen Karten und Listen (Agenda, Termin-Details, Urlaub, Nummern, Erinnerungen) 6 px.
- **Designsystem – Schrift:** sechs Größen (12, 14, 16, 18, 22, 32 px) statt 13. Viele Texte werden 1 px größer; 12 px nur noch für Zusatzinfos auf knappem Platz, in „Mein Tag“ ist 14 px das Kleinste.
- **Designsystem – Abstände und Rundungen:** Abstände im 4-px-Raster (7 Stufen plus Haarlinie statt 14), Rundungen in drei Stufen (6, 14, 20 px statt 8). Wirkt etwas luftiger, Karten und Knöpfe behalten ihre Rundung.
- **Designsystem – feste Farben benannt:** Schrift auf Messing, Schleier hinter Fenstern (jetzt Petrol-Schwarz statt Blaugrau), Uhr im Ruhemodus und Petrol stehen als Werte in `theme.css`. Fehler bei Kalendern in den Einstellungen zeigen ein Warn-Symbol statt ⚠; Regel für Emojis in `docs/GUIDELINES.md`.
- **Woche:** Ein Termin, der in einem laufenden beginnt, liegt wieder ganz sichtbar darüber – vorher verdeckte der angehobene laufende Termin den Anfang des Titels.
- **Monat:** In vollen Kacheln liegt der Balken mehrtägiger Termine nicht mehr über dem ersten Eintrag des Tages.
- **Laufender Termin im dunklen Design** etwas gedämpft statt voll in der hellen Personenfarbe; **Überschneidungen** in der Tagesansicht und iPhone-Liste mit einem Ring um die ganze Karte statt einem zweiten Rahmen innen.
- **Aufgaben-Tafel:** In schmalen Spalten steht „Vorlagen“ als Symbol neben „+ Aufgabe“ (eine Knopfzeile weniger); lange Spalten blenden unten aus, solange noch Aufgaben darunter liegen.
- **„Mein Tag“ – Expedition:** Der Weg zeigt, wie weit es schon zur nächsten Stufe ist, und die Karte blendet rechts aus, statt die nächste Station hart abzuschneiden.
- **Morgenroutine endet mittags:** Aufgaben wie „Anziehen“ stehen nicht mehr bis 18 Uhr offen in „Mein Tag“ und auf der Tafel, sondern nur bis 12:00; was bis dahin nicht geschafft ist, verschwindet still bis zum nächsten Morgen. Jede Routine hat unter Einstellungen → Aufgaben → Routinen eine Auswahl „bis“ (halbstündlich; zuletzt der Beginn der nächsten Routine = kein eigenes Ende), „ab“ und „bis“ sind in allen Zeilen gleich breit.
- **Angemeldete Geräte lesbar:** Unter Konto steht „iPhone“, „iPad“ oder „Mac“ statt des Browser-Texts („Mozilla/5.0 …“) – auch für schon angemeldete Geräte.
- **Eigenes Profil ohne „Person entfernen“:** Unter Konto → Mein Profil lässt sich die eigene Person nicht mehr versehentlich entfernen (geht weiter unter Familie).
- **„Deine Kalender“ ohne Widerspruch:** Ist für Google oder Outlook kein Zugang eingerichtet, verspricht der Hinweis nicht mehr, dass neue Termine dort landen, und nennt genau, welche Anbieter nur gelesen werden; „Verwalter“ statt „Admin“. In der Ersteinrichtung gibt es nur noch „Fertig“ als Ausgang, die Anbieter-Namen stehen linksbündig.
- **Kein dunkler Rahmen nach „Speichern“:** Wer am iPad einen Eintrag antippt, ihn bearbeitet und speichert, sieht danach keinen dunklen Rahmen mehr um den Eintrag. Mit angeschlossener Tastatur bleibt der Rahmen als Orientierung.
- **Menüs schließen beim zweiten Tippen:** Wetter, „Neu“, „Mehr“, Ansicht wählen, „Mein Tag“ (Wer bist du?) und die Sammelkarte „N Termine“ klappen wieder zu, wenn man nochmal auf ihren Knopf tippt – vorher ging das nur durch Tippen daneben.
- **Raster nach den Terminen:** Die Woche zeigt nicht mehr fest 6–22 Uhr, sondern die „Immer sichtbaren Uhrzeiten“ (neu 8–18 Uhr, Einstellungen → Kalender) und erweitert sie von selbst, wenn Termine früher oder später liegen; die Stunden füllen die Höhe. Wer die Zeiten selbst geändert hatte, behält sie. Im Monat werden volle Tage einzeilig, bevor „+N“ kommt.
- **„Mein Tag“ wieder da:** Kinder zählen wieder als Kinder, auch wenn kein Login mit einer Person verknüpft ist (seit dem Morgen des 9.12. fehlten dann „Mein Tag“, Sterne und Stundenplan).
- **Erinnerungen nennen das Kind:** Termin- und Aufgaben-Erinnerungen für Kinder sagen, für wen („in 15 Min. · 14:30 Uhr · für Nutzer 3“); Aufgaben heißen „Noch offen (seit 18:00 Uhr)“. Eigene Termine der Eltern bleiben ohne Namen.
- **Hinweise am Zahnrad ohne Umweg:** Auf einem Reiter steht ganz, was dort zu beheben ist; die Zeile für die übrigen führt direkt zum passenden Reiter statt im Kreis über „Allgemein“.
- **„Mein Tag“:** Offene Karten kräftig umrandet, erledigte ruhig getönt mit Haken – vorher wirkten die erledigten stärker.
- **Aufgaben:** „+ Aufgabe“ und „Vorlagen“ stehen in allen Spalten auf einer Höhe („Mein Tag“ darüber).
- **Woche:** Die oberste Stunde steht ganz unter der Ganztags-Zeile.
- **Felder gestaltet:** Urlaubs-Anspruch und Routine-Uhrzeit wie die übrigen Eingabefelder.
- **Einstellungen am iPhone:** Umschalter in lesbarer Schrift, „2 Wochen“ ganz (bei Bedarf zweite Reihe).
- **Texte einheitlich:** „Erinnerung aufs Handy“ auch bei Aufgaben, Erklärungen in eigener Zeile statt „ – …“, Wochenvorschau „+2 weitere“, „Kalender verbinden (noch 5 frei)“, „PIN falsch – bitte noch einmal“, Hinweis bei Online-Terminen, wo man Erinnerungen einstellt.
- **Gewählte Option gut sichtbar:** Umschalter zeigen die Wahl in jedem Design in der Pillenfarbe (hell bisher kaum zu sehen).
- **Urlaubskalender:** Die Tage im Jahr sind groß genug zum Antippen.
- **Sterne für Kinder:** Oben steht dieselbe Zahl wie im Laden – mit Belohnungen „zum Einlösen“, sonst „diese Woche“ oder gesamt.
- **Versions-Hinweis:** „Bitte neu laden“; nur der Verwalter sieht zusätzlich `kompass-update` (statt „am Mac“), in Messing statt Rot.
- **Kalender-Links:** Statt technischer Fehlermeldungen steht z. B. „Server nicht erreichbar – später erneut versucht“.
- **Dunkles Design:** Die gewählte Ansicht (Tag, Woche, Monat) und andere Umschalter sind in Messing hervorgehoben statt kaum sichtbar.
- **Hinweise am Zahnrad verständlicher:** Statt Fehlercodes steht da, was los ist („Der Push-Dienst nimmt für dieses Gerät nichts mehr an“) und wo man es behebt; „Ansehen“ führt zu Konto → Erinnerungen. Die ganze Liste steht nur unter „Allgemein“, auf den anderen Reitern eine einzige Zeile, die dorthin führt. Zeiten überall gleich geschrieben („9. Dez., 11:00“). Der Rat „aus- und einschalten“ nennt bei fremden Geräten das Gerät selbst.
- **Einheitliche Maße:** Abstände, Rundungen und Schriftstärken kommen überall aus der Design-Skala (auch die Farbe der Schulferien); ein Test hält das so.
- **Dunkles Design klarer:** Termine mischen ihre Personenfarbe auf ein neutrales Dunkel statt auf Petrol (nicht mehr trüb). „Mein Tag“ hat eine ruhige Fläche, Farbe nur oben am Rand und am Bild.
- **Rückgängig-Hinweis** in jedem Design umgekehrt zum Blatt, nachts also hell und gut zu sehen.
- **Anordnung:** „Löschen“ steht im Termin-Formular am iPhone mit Abstand unter „Speichern“; „Weiter“ im Kalenderkopf bleibt beim Blättern an seinem Platz; „Vorlagen“ steht direkt unter „+ Aufgabe“; der runde Neu-Knopf verdeckt im Monat keine Tageszelle mehr; Personenkarten unter Familie ohne Farbstreifen; die Design-Kacheln zeigen echte Farben, „Familie“ mit eigenem Zeichen.
- **Einstellungen am iPhone:** Die Reiter blenden am Rand aus, solange noch weitere folgen.
- **Mein Tag:** Ohne Sterne in dieser Woche steht ein leerer Stern ☆ statt eines Punkts.
- **Überschneidungen überall sichtbar:** Rahmen und ⚠ jetzt auch in Tag, Monat und iPhone-Liste; im hellen Design ein dunklerer Messington. Der Hinweis im Termin lautet „Überschneidung: Nutzer 1 hat da schon „Yoga“ (17:00–18:00)“, mit Wochentag nur bei anderem Tag.
- **Tagesansicht ruhiger:** „Gleich“-Karten getönt mit Farbleiste, volle Farbe nur für „Jetzt“; „Nächster Termin in …“ steht nicht mehr doppelt.
- **„Mein Tag“:** Eine abgehakte Karte bleibt an ihrem Platz. Haken weiß auf Kreis in Personenfarbe, Stufenbalken mit Kontur (auch bei 0 Sternen sichtbar), Schild „für alle“ mit Text, auch beim Vorlesen.
- **„Für wen?“:** Nicht gewählte Personen in voller Farbe, die gewählten mit Ring und Haken.
- **Kein heller Blitz beim Start:** Das zuletzt genutzte Design gilt schon vor dem ersten Bild (dunkles Wand-iPad nachts).
- **Menüs** (Ansicht, Neu, Mehr, „Wer bist du?“): natives Popover am Knopf, klappt am Rand selbst um; Knöpfe sagen „geöffnet/geschlossen“ an.
- **VoiceOver:** „Gelöscht – Rückgängig“ und der Offline-Hinweis werden sicher angesagt; jede Ansicht hat eine Überschrift; Warnungen (Kind-Login, Überschneidung) mit Symbol und fettem Kernsatz.
- **„Kontrast erhöhen“** (iPadOS) macht Nebentexte und Linien kräftiger. Fenster halten am iPhone Abstand zu Kamera und Home-Balken und blenden sanft ein.
- **Schneller:** Die Sekundenanzeige zeichnet nur noch die Uhr neu, eine Meldung unten nicht mehr die ganze App. Alte Safari-Sonderwege entfernt.
- **Erinnerungen:** Erneuert der Push-Dienst ein Abo, meldet sich das Gerät selbst neu beim Server an.

### Ausfälle sichtbar
- **Erinnerungen kommen nicht an:** Lehnt der Push-Dienst ein Gerät dauerhaft ab (z. B. 403) oder ist er mindestens dreimal in Folge und länger als eine Stunde nicht erreichbar (ein kurzer Aussetzer meldet nichts mehr, auch nicht Stunden später; die Geräteliste folgt derselben Regel), steht oben in den Einstellungen „Erinnerungen kommen auf „iPhone“ (…) nicht an“ mit Abhilfe. In der Geräteliste heißt es dann „Nicht zugestellt seit …“ statt weiter „Zuletzt zugestellt“.
- **Erinnerungsprüfung scheitert:** Klappt die minütliche Prüfung länger als 5 Minuten nicht, erscheint „Erinnerungen werden gerade nicht geprüft“ mit Ursache.
- **Wochenvorschau:** Scheitert am Sonntag das Laden der Woche, holt die nächste Minute die Vorschau nach, statt sie zu verlieren.
- **Sicherungsordner unlesbar:** Die Statusabfrage meldet das als Fehler der Sicherung, statt selbst zu scheitern. Die Warnung „Kompass kann gerade nicht speichern“ bleibt dabei sichtbar.
- **Google/Outlook bremst oder ist gestört** (429, 5xx, Kontingent): Kompass pausiert den Abgleich je Kalender 2, 4, 8 … höchstens 30 Minuten (oder so lange, wie der Anbieter verlangt) statt jede Minute weiter zu fragen; der letzte Stand bleibt sichtbar. Der Hinweis am Zahnrad kommt nach 30 Minuten statt nach 2 Stunden.
- **Kalender-Link mit kaputten Terminen:** Fehlen einem Link Termine, weil sie fehlerhaft sind, steht das jetzt am Kalender („… fehlerhaft und fehlen“), statt still zu verschwinden. Der Hinweis bleibt bis zum nächsten Abruf des Links stehen, statt je nach angezeigtem Zeitraum zu kommen und zu gehen.
- **Online-Konto ohne Zugang:** Fehlt einem Google-/Microsoft-Konto das Token, heißt es „Zugang abgelaufen – bitte Konto neu verbinden“ statt eines Absturzes im Abgleich.
- **Schulferien fehlen:** Konnte Kompass die Ferien eines gewählten Landes nicht laden, steht oben in den Einstellungen „Schulferien fehlen“ – sonst erschienen Aufgaben „an Schultagen“ unbemerkt auch in den Ferien. Nach einer Woche ohne Aktualisierung gibt es einen Hinweis.

### Sicherheit und Betrieb
- **Sicherungen bei falsch gehender Server-Uhr:** Eine Kopie mit einem Datum in der Zukunft gilt nicht mehr als neueste – sonst hätte Kompass bei einer defekten Datei einen veralteten Stand geladen und die Sicherung frisch gemeldet, obwohl keine neue mehr entstand. Solche Kopien werden beim Aufräumen zuerst gelöscht (gilt auch am zweiten Ort).
- **Erinnerungen:** Eine wegen der Geräte-Grenze abgelehnte Anmeldung meldet kein anderes Gerät mehr ab.
- **Rückweg eines Updates:** Die Kopie von vor dem Update wird mit den Rechten des Dienstnutzers zurückgespielt statt als root (Audit H5).
- **Schneller und kleiner:** Ortszeit-Rechnungen bauen ihre Zeitformate nur noch einmal je Zeitzone (Urlaubsansicht). `db.json` und jede Sicherung werden ohne Einrückung gespeichert (rund 30 % kleiner). Das Update baut auf dem Server nur die Oberfläche (`npm run build:ui`), die Typprüfung läuft schon in GitHub Actions.
- **Wiederherstellen und Verwaltungsbefehle bei laufendem Kompass:** `npm run restore` und `npm run reset-password` brechen ab, solange der Dienst läuft (sonst überschriebe er die wiederhergestellten Daten beim nächsten Speichern).
- **Kleinere Dateien:** Jede Code-Datei liegt wieder unter 150 Zeilen (u. a. `src/apiClient.ts`, `src/components/overlays.tsx`, `server/offsiteCrypto.ts`, `server/openHolidays.ts`, `server/sync/{auth,toEvent,icsZone}.ts`).
- **Aufgeräumt:** eine gemeinsame Uhrzeit-Prüfung, eine gemeinsame scrypt-Ableitung für Passwörter und Zweitsicherung (`server/kdf.ts`), ungenutzte Helfer und die npm-Skripte `typecheck`/`lint` entfernt.
- **Termin zweimal kurz hintereinander verschoben:** Das zweite Ziehen meldet keinen Schein-Konflikt mehr („anderes Gerät hat geändert“), auch wenn die neue Terminliste noch nicht da ist.
- **Zwei Updates kurz nacheinander nach einem Absturz:** Nur eines übernimmt die verwaiste Sperre; das andere bricht mit „Es läuft schon ein Update“ ab, statt parallel loszulaufen.
- **Fremde oder beschädigte `db.json`:** Eine Datei ohne bekannte Datenversion wird nicht mehr still als aktuell übernommen; Kompass startet mit klarer Meldung nicht.
- **Suchparameter geprüft:** Suche höchstens 100 Zeichen; alle Suchparameter laufen über die zentrale Eingabeprüfung.
- **Schlüssel der Zweitsicherung:** zählt zur gemeinsamen Grenze von zwei gleichzeitigen scrypt-Berechnungen, damit Sicherung und viele Login-Versuche den Speicher nicht gemeinsam überlasten.
- **Online-Kalender bremst, Termin gespeichert:** Die bekannten Termine des Kontos bleiben sichtbar (samt Erinnerungen), statt bis zum Ende der Pause zu verschwinden. Kompass fragt gleich danach einmal neu, damit der neue Termin erscheint; bremst der Anbieter weiter, verdoppelt sich die Pause wie gewohnt.
- **Hinweise am Zahnrad auf dauerhaft offenen Geräten:** Ein gleichbleibender Ausfall (Erinnerungsprüfung, Konto, Sicherung, Ferien) erscheint jetzt, sobald seine Schonfrist um ist – vorher erst, wenn sich die Antwort des Servers änderte, am Wand-iPad also womöglich nie.
- **Datenversion 41:** Seit die Zugangsdaten verbundener Kalender verschlüsselt in `db.json` stehen, hält die höhere Version ältere Kompass-Versionen von der Datei fern (sie meldeten sonst bei allen Konten „Zugang abgelaufen“), und das Update legt vorher die Kopie „vor-update“ an.
- **Schlüssel `data/secret.key`** in der Doku (SYNC, Sicherung, Umzug): gehört zu `db.json`, die Sicherung am zweiten Ort nimmt ihn mit.
- **Login für ein Kind:** Unter Verwaltung → „Neues Login“ warnt Kompass, wenn die gewählte Person als Kind zählt – ein Login hat immer Elternrechte (Eltern-PIN, Einstellungen), Kinder nutzen das Wand-iPad.
- **Anmelde-Cookie und HSTS:** Mit `PUBLIC_URL=https://…` immer als „nur über https“ gesetzt – unabhängig davon, ob der Proxy `X-Forwarded-Proto` mitschickt.
- **Update ohne Internet:** Scheitert `npm ci` beim Update, kommen die Pakete der laufenden Version zurück – vorher fehlten sie, und Kompass startete nach dem nächsten Neustart nicht mehr. Der Rückweg zur alten Version braucht kein zweites `npm ci`. Zwei Updates gleichzeitig sind gesperrt.
- **Dienst startet nicht:** systemd versucht es gut zwei Minuten lang (zehn Versuche) statt endlos alle 5 Sekunden, und ein wiederholter Start legt keine weitere Kopie „vor-update-…“ an. `npm run service:start` setzt die Grenze zurück.
- **Update als root** (`kompass-update`): Installationsskripte der Pakete laufen nicht mehr (`npm ci --ignore-scripts`).
- **iCloud/CalDAV:** Das Passwort folgt Weiterleitungen nur zum eingetragenen Server und dessen Unteradressen (bei iCloud zu `*.icloud.com`), nicht mehr zu Nachbarn derselben Domain.
- **Sicherung am zweiten Ort:** Lässt sich eine alte Kopie nicht löschen, zählt die neue trotzdem als geklappt (nur ein Protokolleintrag statt Fehler am Zahnrad).
- **Eltern-PIN** festlegen oder entfernen erreicht das Wand-iPad sofort.
- **Zugangsdaten verbundener Kalender** (Tokens, App-Passwörter) stehen verschlüsselt in `db.json` und den Tagessicherungen; der Schlüssel liegt in `data/secret.key`, nicht neben den Sicherungen.
- **Server-Protokoll:** Unter Linux begrenzt logrotate `server.log` auch im Dauerbetrieb (wöchentlich, höchstens 10 MB), nicht nur beim Neustart.
- **Eltern-PIN gesperrt** nach zu vielen Fehlversuchen am Wand-iPad: Eltern heben die Sperre am eigenen Handy auf (Einstellungen → Kinder), statt bis zu 60 Minuten zu warten.
- **Uhr zurückgestellt** (Zeitabgleich): keine doppelten Erinnerungen mehr.
- **Online-Kalender:** Programmfehler erscheinen als solche statt als „Anbieter gerade nicht erreichbar“.

### Behoben
- **Probelauf beim Zurückspielen** prüft jetzt auch den Schlüssel der Sicherung (vorher „geklappt“, und das echte Zurückspielen brach ab) und nennt Kalender-Zugänge, die danach neu verbunden werden müssen.
- **Alte Kopien** vor Updates und vor dem Zurückspielen werden nach 60 Tagen aufgeräumt (die neuesten 3 je Art bleiben); ältere enthielten Kalenderzugänge im Klartext.
- **Zurückspielen:** Lässt sich die Datenbank nicht ersetzen, kommen auch die bisherigen Fotos zurück an ihren Platz (vorher blieben die Fotos der Sicherung neben dem alten Stand liegen); eigener Test für den Rückweg.
- **Browser-Tests:** Testlauf, Testserver und Browser rechnen in derselben Zeitzone (vorher auf Rechnern in UTC eine Stunde versetzt, fünf Tests rot); neuer Test für den Abendmodus „Auto“ am Wand-iPad.
- **Ohne Verbindung gelöscht:** Ein gerade gelöschter Termin taucht nicht mehr kurz aus dem Offline-Speicher wieder auf.
- **Termin-Formular:** Datumsfeld leeren macht das Ende nicht mehr zu „NaN“.
- **Ohne Verbindung:** Termine, die aus schon Geladenem einspringen, behalten ihr echtes Alter, statt als gerade geladen zu gelten.
- **Hängende Verbindung:** Anfragen an den Kompass-Rechner geben ohne Antwort auf (Lesen nach 45 Sekunden, Ändern nach 2 Minuten) und zählen wie „keine Verbindung“ (Knöpfe bleiben nicht endlos beschäftigt, der letzte Stand greift).

### Intern
- **Sterne-Konto** (`server/stars.ts`): einziger Ort, der Sterne, Wochen-Log, gefeierte Stufe und Eingelöstes schreibt; „Neu beginnen“ und „Person löschen“ nutzen dieselbe Aufräumliste, Regeln ohne HTTP getestet.
- **Termin-Schreiber** (`src/lib/eventWriter.ts`): Formular, Ziehen und Rückgängig fragen nicht mehr selbst nach eigener oder Online-Herkunft; der Umbau Termin → Eingabe steht nur noch einmal (mit Fake-Schnittstelle getestet).
- Neue Browser-Tests: Änderung am Handy erscheint live am Wand-iPad; Ziehen mit Konflikt. Rückgängig-Tests ohne 6,5 s echtes Warten, „ist nicht da“-Prüfungen erst nach sichtbarem Signal. Test, dass der minütliche Zeitgeber Fehler der Erinnerungsprüfung meldet.
- „Für wen?“ wird für Kalender-Links und verbundene Konten an einer Stelle angewendet (`chosenPeople`).
- Feste Abstände und Schriftgrößen aus Inline-Styles in Hilfsklassen mit den Design-Werten (`src/styles/utils.css`).
- **Eltern-PIN als ein Modul** (`server/parentPin.ts`): festlegen, löschen, entsperren, Stand und Sperre an einer Stelle; die Route übersetzt nur noch. PIN-Zähler der Bremse am Merkmal statt am Namen erkannt, Hash-Erneuern mit dem Login geteilt. Verhalten unverändert.
- **Hinweise als Server-Modul** (`server/problems.ts`, `GET /problems`): Der Server stellt die Hinweise am Zahnrad fertig zusammen (eine Abfrage jede Minute statt fünf); den Grund einer Störung (neu verbinden, Zugriff verweigert, nicht gefunden, nicht erreichbar) hält er beim Fehler fest (`lastErrorKind`, Datenversion 43), statt ihn aus dem Text zu erraten. Zeiten in den Hinweisen in der Zone des Servers.
- `shared/settings.ts` und `server/migrations.ts` geteilt (Aufbau/Standardwerte bzw. abgeschlossene Schritte 1–20 in eigenen Dateien).

## 0.4.0 – 2026-12-08

Betrieb auf einem Linux-Server, Schulfrei-Tage, Personentyp „Verwandte“, Abendmodus, Zustand unter Verwaltung und Erinnerungen aus Google – dazu die Fehler aus dem Review vor dem Release behoben.

### Neu
- **Schulfrei-Tage:** Ein ganztägiger Termin (z. B. „Krank“, beweglicher Ferientag, Brückentag) bekommt unter „Mehr“ den Schalter „Schulfrei“. An diesen Tagen zeigt der Stundenplan „frei“ mit dem Titel des Termins, und Aufgaben „an Schultagen“ erscheinen weder in „Mein Tag“ noch als Erinnerung. Das gilt nur für die Personen des Termins – ohne Person für alle Kinder. Nur bei Terminen in Kompass, nicht bei Online-Kalendern. Datenstand 40.
- **Personentyp „Verwandte“ (optional):** Unter Einstellungen → Familie lässt sich eine Person ohne eigenen Login als „Verwandte“ markieren, z. B. Großeltern. Sie zählt dann nicht mehr als Kind, auch ohne Geburtsdatum: kein „Mein Tag“, keine Sterne, kein Stundenplan, und ihre Termine lösen bei „Meine Termine“ keine Erinnerungen bei den Eltern aus. Ohne Schalter bleibt alles wie bisher.
- **Abendmodus am Wand-iPad:** Ab 19 Uhr liegt ein warmer, halbdunkler Schleier über Kompass – weniger helles, bläuliches Licht vor dem Schlafengehen. Er endet morgens mit der Ruhezeit (anfangs 6 Uhr), Tippen funktioniert wie immer. Uhrzeit und An/Aus unter Einstellungen → Anzeige → Nachts; gilt wie der Ruhemodus („Auto“ = nur am Wand-iPad). Die Helligkeit der iPad-Beleuchtung selbst kann eine Web-App nicht ändern.
- **Kompass auf einem Linux-Server:** `npm run service:install` richtet auf Linux (Debian) einen systemd-Dienst ein – eigener Nutzer, lauscht nur lokal, schreibt nur in `data/`. `npm run update` und die übrigen `service:`-Befehle funktionieren dort genauso wie am Mac. Anleitung für Seedbox oder VPS samt Tailscale und Umzug vom Mac: `docs/SETUP-Linux.md`.
- **Erinnerungen aus Google in Kompass:** Ist bei einem Google-Termin eine Erinnerung fällig (z. B. „30 Min. vorher“ oder die Standard-Erinnerung des Kalenders), steht oben am Wand-iPad und in der App ein Hinweis in der Farbe des Termins: „Zahnarzt · in 20 Min. · Praxis“, bei Ganztags-Terminen „Ausflug · morgen“. Er bleibt bis zum Beginn; Antippen öffnet den Termin, „×“ blendet ihn auf diesem Gerät aus. Im Termin steht „Erinnerung: 30 Min. vorher“. Nur bei per Google-Anmeldung verbundenen Kalendern; die Ganztags-Standards von Google gibt die Schnittstelle nicht heraus.
- **Zustand unter Verwaltung:** Einstellungen → Verwaltung zeigt ganz oben, ob alles läuft: Stand des Kompass-Rechners, letzte tägliche Sicherung, Sicherung am zweiten Ort und für jedes angemeldete Gerät die App-Version. Ein Gerät mit altem Stand fällt auf („veraltet, am Gerät neu laden“). Geräte melden ihren Stand ab diesem Update beim nächsten Öffnen.
- **Eigene Farbe für „Alle“:** Unter Einstellungen → Familie bekommen Termine und Aufgaben der ganzen Familie (ohne bestimmte Person), die Spalte „Alle“ und der Knopf „Alle“ oben eine der Personenfarben statt Grau. Anfangs bleibt alles grau.
- **Routinen für Aufgaben:** Aufgaben lassen sich einer Morgen- oder Abendroutine zuordnen. Eine Routine erscheint erst ab ihrer Uhrzeit und nur bis zur nächsten (Abendroutine ab 18:00 bis zur Morgenroutine). Kinderaufgaben brauchen dafür keine eigene Uhrzeit mehr.
- **Mehrtägige Termine mit Uhrzeit** stehen als durchgehender Balken über die Tage.
- **Ganztags-Zeile mit „+N weitere“** statt abgeschnittener Balken; Ganztägiges etwas kleiner.
- **Termin-Notizen** sind im Termin-Fenster dezent als Notiz gekennzeichnet.
- **Mehr Vorlagen für Kinder:** Duschen, Hände waschen, Haare kämmen, Schlafanzug anziehen, Instrument üben, Spielzeug aufräumen, Schuhe wegräumen, Wäsche in den Korb und Tisch abräumen – jeweils mit eigenem Bild.
- **Sterne auf 0 setzen:** Eltern beginnen unter Einstellungen → Kinder → „Sterne“ je Kind neu bei 0 (alle Sterne, Woche, Stufe und Eingelöstes), mit „Rückgängig“.
- **Countdown nur für Nahes:** „Mein Tag“ zeigt Vorfreude nur noch bis höchstens drei Wochen voraus – nicht mehr „56-mal schlafen“.
- **„Für wen?“ bei Serien:** wahlweise nur für diesen Termin oder für die ganze Serie (z. B. das wöchentliche Training von Vater und Sohn einmal zuordnen).
- **„Für wen?“ bei Google-, Outlook- und iCloud-Terminen:** Eltern wählen im Termin, wen er betrifft (z. B. ein Elternteil und ein Kind). Die Wahl gilt nur in Kompass, der Online-Kalender bleibt unverändert.
- **„Für wen?“ auch bei Kalender-Links** (z. B. Google als iCal-Link): direkt in der Termin-Ansicht antippen; am Wand-iPad nach Eltern-PIN.

### Geändert
- **Schnellerer Start:** Das Termin-Fenster wird erst beim ersten Antippen geladen (offline weiterhin vorab gespeichert). Das Startpaket sinkt von 136 auf 129 KB und liegt wieder unter der Grenze.
- **Woche ruhiger:** Termine sind nur noch hell getönt mit einer Farbleiste links in der Personenfarbe. Der laufende Termin ist voll eingefärbt und leicht angehoben, die heutige Spalte ist leicht rot hinterlegt. Am iPhone gilt dasselbe für die Tagesliste.
- Pakete aktualisiert: `lucide-react` 1.89.0, `typescript-eslint` 8.75.0 (`npm audit`: 0 Lücken).
- **Server auf Hono 5:** `hono` 5.0.0 statt 4.13 – für die Familie ändert sich nichts. Kein Code-Umbau nötig (Kompass nutzt keine der entfallenen Funktionen; TypeScript stand schon auf `Bundler`, Node ≥ 22.18). Alle Prüfungen und Browser-Tests grün.
- **Kalender nutzt die Breite**, Seitenleiste schmaler, „Stundenplan“ heißt in der Leiste „Schule“, der Neu-Knopf ist rund mit weißem Rand.
- **Kräftigere Personenfarben:** Die 10 Farben unter Einstellungen → Familie sind etwas satter, Schrift darauf bleibt gut lesbar. Gewählte Farben werden beim Update automatisch auf den neuen Ton gleichen Namens umgestellt. Ringe und Haken nutzen überall die Farbe der Person, auch „Alles erledigt“ und „Mein Tag“; der Profilring ist etwas dicker.
- **Bildvergleich ausgelagert:** Der Vergleich mit Referenzbildern ist nicht mehr Teil der Prüfungen und macht `main` nicht mehr rot. Bei Bedarf freiwillig über `npm run e2e:bildvergleich` oder „Bildvergleich (freiwillig)“ in GitHub.
- **Kalender verbinden unter „Kalender“:** Online-Kalender (je Person und für die ganze Familie) richtet ihr jetzt im Reiter „Kalender“ ein, ganz oben. „Familie“ zeigt nur noch die Personen.
- **Kalender-Woche lesbarer:** Die Uhrzeit steht fett vor dem Titel („16:45 Fussballtraining“), bei längeren Terminen „von – bis“ darüber – einstündige Termine schneiden die Uhrzeit nicht mehr ab. Titel eine Stufe kleiner, damit er meist ganz passt. Halbe Stunden als gepunktete Linie (wie in Outlook).
- **Einstellungen übersichtlicher:** „Anzeige“ ist nach Themen geordnet (Design, Kalender, Nachts, Bildschirm) statt in „Für alle Geräte“ und „Nur dieses Gerät“ geteilt – Design und Ruhezeit stehen nur noch einmal. Was für alle Geräte gilt, trägt das Schild „Alle Geräte“. „Uhr mit Sekunden“, „Zurück zur Startansicht“ und die Startansicht der Familie sind dorthin umgezogen.
- **„Erweitert“ nur für den Verwalter:** Der Schalter (anfangs aus, jetzt auch am iPhone) blendet Konto und Verwaltung ein – alles, was nur der Verwalter kann. API-Schlüssel stehen jetzt unter Verwaltung statt unter Konto.
- **Schulferien:** Bundesländer als offizielle Kürzel (BW, BY, BE …) in zwei gleichmäßigen Reihen.
- **Doku auf den Betrieb auf einem Linux-Server angepasst:** README, SECURITY, Einrichtungs- und Sync-Anleitungen sowie zwei Hinweise in der App (Sicherung am zweiten Ort, Speicherfehler) nennen den Kompass-Rechner statt nur den Mac. Beim Umzug vom Mac jetzt `service:remove` statt `service:stop` – sonst startet der alte Mac-Dienst bei der nächsten Anmeldung wieder und verschickt doppelte Erinnerungen.

### Behoben
- **Wochenkopf ohne doppeltes Satzzeichen:** „Mo. 7“ statt „Mo., 7“.
- **Neu → Termin** beginnt zur nächsten vollen Stunde (z. B. 13:00) statt minutengenau (12:52).
- **Fehler sichtbar:** Die Suche sagt, wenn sie nicht klappt; unter Verwaltung → Zustand steht „Nicht erreichbar“ statt dauerhaft „wird geladen …“.
- **VoiceOver:** Die Leiste meldet den gewählten Bereich, der rote Punkt „Keine Live-Verbindung“ hat einen Namen, Fehler im Termin-Fenster werden vorgelesen.
- **Google-Termine: Ort und Notiz lassen sich löschen.** Vorher kam ein gelöschter Ort nach dem nächsten Abgleich wieder, weil leere Felder gar nicht an Google gingen.
- **Serie auf andere Uhrzeit gelegt:** Ausgelassene Termine bleiben ausgelassen. Vorher tauchten sie wieder auf, sobald sich nur die Uhrzeit änderte.
- **Person gelöscht:** Sie verschwindet auch aus „Für wen?“ bei Terminen aus Online-Kalendern. Termine nur für sie gelten dann für die ganze Familie, statt still niemanden mehr zu erinnern.
- **Login-Bremse über Tailscale:** Geräte mit privater IPv6-Adresse (wie bei Tailscale) zählen jetzt einzeln. Vorher konnte ein Gerät mit vielen Vertippern alle anderen mitsperren.
- **„Aktualisieren“ in der Leiste** sagt jetzt Bescheid, wenn der Kompass-Rechner nicht antwortet, und startet bei Doppel-Tipp nur einen Abruf.
- **Termin ohne Netz verschoben:** Er springt mit der Meldung „nicht verschoben“ an die alte Stelle zurück, statt dort zu stehen, wo er nicht gespeichert ist.
- **„Verwandte“ umgeschaltet:** „Mein Tag“ und Stundenplan auf anderen Geräten passen sich sofort an.
- **Eltern-PIN ändern sperrt sofort:** Wer die Eltern-PIN ändert oder löscht, beendet damit auch einen gerade laufenden Eltern-Modus am Wand-iPad. Vorher blieb er mit der alten PIN noch bis zu 15 Minuten offen.
- **Linux-Dienst meldet nur „läuft“, wenn er wirklich läuft:** `npm run service:install` wartet kurz und prüft, ob der Dienst gleich wieder abstürzt. Es lehnt außerdem ab, was der Dienst nicht sehen könnte (Node oder Kompass unter /home bzw. /root, z. B. über nvm), Systemordner als `DATA_DIR`/`BACKUP_DIR` sowie ungültige Angaben in `KOMPASS_USER`/`KOMPASS_HOST`.
- **Kalender-Name wird nicht mehr still gekürzt:** Unter „Bearbeiten“ darf der Name so lang sein wie das Konto (80 Zeichen), etwa eine lange E-Mail-Adresse.
- **Kontraste überall lesbar (WCAG AA):** Restzeit im laufenden Termin („noch 30 Min.“) in Terminschrift statt Rot, Kürzel in den Personenkreisen im Dunkelmodus dunkler, gedimmte Zeiten und Angaben in Terminen etwas kräftiger, Anbieter-Kürzel (Google, iCloud, Kalender-Link) auf dunklerem Grund. Ein Browser-Test misst jetzt jede Schrift in allen drei Designs.
- **Sicherung am zweiten Ort:** Der Dateiname nutzt jetzt das Datum in der Zeitzone des Haushalts wie die Tagessicherung (vorher die Zeitzone des Rechners).
- **Logo behält die Kalenderansicht:** Wer im Kalender z. B. auf „Woche“ umgestellt hat, landet beim Tippen aufs Logo wieder in der Woche (heute) statt in der Startansicht. Nur das Wand-iPad kehrt nach Leerlauf zur eingestellten Startansicht zurück.
- **Anleitung Wand-iPad:** Beim Geführten Zugriff steht jetzt, dass dessen eigene „Automatische Sperre“ auf „Nie“ muss – sonst geht der Bildschirm trotz „Bildschirm wachhalten“ aus.
- **Bildschirm wachhalten am Wand-iPad:** Gibt das iPad die Wachhaltung frei (kurz gesperrt, App-Wechsel, nach dem Ruhemodus), holt Kompass sie beim nächsten Tippen zurück. Bisher klappte das nur beim allerersten Tippen nach dem Start – danach wurde der Bildschirm trotz https nach der „Automatischen Sperre“ dunkel. Die Einstellung zeigt jetzt, ob die Wachhaltung gerade aktiv ist.
- **Google/Outlook/iCloud kurz gestört:** Die Termine verschwinden nicht mehr vom Wand-iPad (samt Erinnerungen) – Kompass zeigt den letzten guten Stand, der Fehler steht trotzdem am Konto.
- **Outlook-Kalenderliste neu laden** während einer Störung ersetzt die Liste nicht mehr stillschweigend durch den Hauptkalender.
- **Erinnerungen:** Ist der Push-Dienst von Apple/Google kurz gestört, versucht Kompass es nach 15 s und 1 Min. erneut. Scheitert eine Prüfung, holt die nächste Minute sie nach. Tägliche Aufgaben öffnen sich morgens auch dann wieder (und erinnern), wenn nachts kein Gerät die Aufgaben geladen hat.
- **Löschen mit „Rückgängig“:** Scheitert das endgültige Löschen (Rechner nicht erreichbar), erscheint ein Hinweis, statt dass der Eintrag still wieder auftaucht. Gelöschtes blinkt nach Ablauf der Frist nicht mehr kurz auf. Ein nach der Frist wiederhergestellter Urlaub/Vorfreude-Termin behält seine Art.
- **Hinweis „Tägliche Sicherung klappt nicht“** oben in den Einstellungen, wenn `data/backups` nicht beschreibbar ist.
- **Einstellungen gespeichert** (z. B. Bundesland, Schulferien): der Kalender zeigt die Änderung sofort, nicht erst nach 5 Minuten.
- **Termin-Formular:** gleiche Uhrzeit für Beginn und Ende ergibt einen Hinweis statt eines 24-Stunden-Termins; ein geleertes Datumsfeld führt nicht mehr zum Absturz. „Wiederholen bis“ rechnet mit dem Beginn-Tag in Ortszeit (Termine kurz nach Mitternacht).
- **Monatsansicht:** misst nach dem Laden der Schrift neu (kein falsches „+1“).
- **Wand-iPad:** Design umschalten oder Anlegen, das Kinder ohnehin dürfen, hält den Eltern-Modus nicht mehr offen. Im Eltern-Modus lassen sich keine API-Schlüssel anlegen und kein Passwort ändern. Tippen auf einer Tastatur zählt als Benutzung.
- **iCloud:** Ändern ohne Termin-Verweis legt keinen Geistertermin mehr an. Logins anlegen hält die Grenze von 10 Personen ein.
- **iCloud-Termin verschieben oder ändern** löscht nicht mehr Notiz, Erinnerungen, Teilnehmer und Links des Termins; die Notiz steht jetzt auch im Formular.
- **Outlook-Termin verschieben** ersetzt den Inhalt (z. B. Teams-Link, lange Einladung) nicht mehr durch die gekürzte Vorschau.
- **Serien in Google/iCloud** mit „Wiederholen bis“ enden am richtigen Tag (Termine kurz nach Mitternacht bekamen ein Vorkommen zu viel).
- **Sterne:** Eine lange stehende erledigte Aufgabe öffnen und wieder abhaken gibt keinen zweiten Stern mehr.
- **„Erledigte entfernen“** löscht nur, was gerade zu sehen ist – nicht auch die per Personen-Filter ausgeblendeten Einträge.
- **Tag der Zeitumstellung:** Termine, Jetzt-Linie und Antippen im Zeitraster liegen nicht mehr eine Stunde daneben.
- **Hinweise:** „steht schon auf der Liste“ erscheint auch beim Anlegen über das Fenster; „Rückgängig“ nach Ablauf der Frist zeigt seinen Hinweis wieder.
- **Logins verwalten:** Eine abgelehnte Änderung (z. B. zu kurzes Passwort) übernimmt nichts mehr halb. Das eigene Profil legt keine 11. Person an.

## 0.3.0 – 2026-12-06

Barrierefreiheit, stärkere Schlüssel, aufgeräumte Technik und viele Verbesserungen fürs Wand-iPad.

### Neu
- **Besser bedienbar mit VoiceOver und Tastatur:** Fenster („Neuer Termin“, Suche, „Mein Tag“ …) sind jetzt echte Fenster des Browsers: Die Seite dahinter ist für VoiceOver und die Tab-Taste unerreichbar, Escape schließt, danach steht der Fokus wieder auf dem Knopf, der das Fenster geöffnet hat. Eingabefelder sind mit ihrer Beschriftung verbunden (VoiceOver liest „Benutzername“ statt nur „Textfeld“; Antippen der Beschriftung setzt den Cursor ins Feld). Mit Tastatur zeigt ein deutlicher Ring, wo man gerade ist. Zu kleine Tippflächen sind jetzt mind. 44 px groß (Zahlenfelder, Suche am iPhone, Personenwahl, Stundenplan bearbeiten, Wetter, Aufgabentexte); Termine im Kalender bleiben so groß wie ihre Dauer.
- **Design-Werte statt fester Zahlen:** Abstände, Rundungen, Schriftgrößen und -stärken kommen aus wenigen Stufen in `src/styles/theme.css` (vorher 33 Schriftgrößen, 22 Rundungen). Kaum sichtbar: Halbe Pixel und Zwischenwerte rücken auf die nächste Stufe. Doppelt vergebene Klassen sind aufgelöst (Umschalter in Kopfzeile und Einstellungen sind jetzt eine Klasse; die Fortschrittsleiste der Ersteinrichtung steht wieder nebeneinander statt untereinander).
- **Neue Schrift „Nunito“:** freundlicher und runder, auch für Kinder gut lesbar. Sie liegt der App bei (kein Abruf aus dem Internet) und funktioniert auch offline.
- **Kalender in einer Personenkarte gehört dieser Person:** Ist dort bei „Für wen?“ niemand gewählt, erscheinen die Termine trotzdem in der Farbe der Person (vorher grau für alle). „Alle“ gibt es nur noch unter „Kalender für die ganze Familie“; in einer Personenkarte lassen sich weitere oder andere Personen wählen.
- **Wand-iPad spart Akku:** Im Ruhemodus (nachts) hält Kompass den Bildschirm nicht mehr wach – mit „Automatische Sperre → 2 Minuten“ geht er dann wirklich aus, statt schwarz, aber beleuchtet weiterzulaufen. Tippen weckt ihn. Außerdem tickt die Uhr oben ohne Sekunden nur noch einmal pro Minute und der gesperrte Eltern-Knopf gar nicht mehr.
- **Kein doppelter Termin mehr aus zwei Kalendern:** Steht derselbe Termin (gleicher Titel, Beginn und Ende) in zwei verbundenen Kalendern – z. B. „Training“ im Vereinskalender und im eigenen Google-Kalender –, zeigt Kompass ihn einmal, mit den Personen beider Kalender. Ist einer davon bearbeitbar (Google/Outlook/iCloud), wird dieser gezeigt. Eigene Termine, Feiertage und Geburtstage bleiben unberührt.
- **Fotos in der Sicherung am zweiten Ort:** Die verschlüsselte Tageskopie enthält jetzt auch die Personenfotos; `npm run restore` spielt sie mit zurück. Ältere Sicherungen (nur Daten) lassen sich weiter zurückspielen.
- **Probelauf fürs Zurückspielen:** `npm run restore -- --probe <datei>` prüft, ob sich eine Sicherung öffnen und zurückspielen ließe, und ändert nichts (Kompass darf dabei laufen).
- **Wand-iPad holt neue Versionen selbst:** Die App fragt stündlich nach einer neuen Version und lädt neu, sobald 2 Minuten niemand getippt hat und kein Fenster offen ist.
- **Nach `npm run update` keine alten Grafiken mehr:** Seite, Icons und Manifest fragt der Browser bei jedem Laden neu an (nur Dateien mit Prüfwert im Namen bleiben gespeichert). Offene Geräte merken den Neustart des Kompass-Rechners und holen die neue Version sofort; wer gerade die Seite öffnet oder neu lädt, sieht sie direkt.
- **Sicherung am zweiten Ort holt nach:** Änderungen kurz nach der letzten stündlichen Kopie landen nach Ablauf der Stunde auch ohne weiteres Speichern dort.
- **Hinweis „Daten aus einer Sicherung geladen“**, wenn `db.json` beim Start defekt war.
- **Hinweis „Kompass kann gerade nicht speichern“** oben in den Einstellungen, wenn `db.json` sich nicht schreiben lässt (z. B. Platte voll).
- **Kalender-Link für mehrere Personen:** Unter jedem Link-Kalender steht „Für wen?“ mit allen Personen zum Antippen – z. B. Vater und Sohn für den Vereinskalender. Die Termine gehören dann beiden (Farbe der ersten Person, Filter je Person findet sie); sehen können sie alle. Keine Auswahl = ganze Familie (grau). Behoben: Wer bisher im Auswahlfeld eine Person wählte, schob den Kalender in deren Karte – er verschwand aus der Liste „Kalender für die ganze Familie“. Jetzt bleibt er, wo er verbunden wurde. Datenstand 29.
- **Link zum Original bei Kalender-Abos:** Bringt ein Abo-Termin einen Link mit (iCal-Feld URL), steht im Termin ein Knopf dazu – bei SpielerPlus „Zu-/Absage in SpielerPlus“. Nur https-Links; am Wand-iPad ausgeblendet (würde Kompass verlassen).
- **Urlaubsansicht:** Die Pfeile springen einen Monat statt ein Jahr. Rechts haben Urlaube, Brückentage, Schulferien und Geburtstage einen eigenen Kopf mit Symbol in der Legenden-Farbe, großem Titel, Anzahl und einer Zeile Zusammenfassung; bei Urlauben stehen die Namen statt Symbolen.
- **Anfangsbuchstabe statt 🙂:** Personen ohne Foto und ohne gewähltes Symbol zeigen ihren Anfangsbuchstaben auf der Personenfarbe (Kopfzeile, Aufgaben, Termine). Beginnen zwei Namen gleich, kommt der Buchstabe dazu, der sie unterscheidet (Dora/Dina ⇒ „Do“/„Di“). Beim Symbol gibt es dafür „Aa“. Bestehende Platzhalter 🙂 werden beim Update umgestellt (Datenstand 28); selbst gewählte Symbole bleiben.
- **Logo wie im Entwurf:** schlichter Messingring mit roter und heller Nadel – in der Leiste, beim Anmelden und als App-Symbol (Home-Bildschirm: Kompass einmal neu hinzufügen, damit iOS das neue Symbol übernimmt).
- **Heute in der Woche:** „So., (6) Heute“ in einer Zeile – Ziffer weiß auf roter Pille. In schmalen Spalten weicht zuerst das „+“, sehr schmal auch das Wort.
- **Absturzschutz:** Stürzt ein Bereich ab, steht dort „Hier hat etwas nicht geklappt“ mit „Neu laden“ und „Zur Startansicht“ – statt weißer Seite. Leiste und Kopfzeile bleiben bedienbar; nach 60 Sekunden lädt die Seite selbst neu (Wand-iPad heilt sich). Der Fehler steht als `[app-fehler] …` im Server-Log (bleibt auf dem Rechner).
- **Tagwechsel um Mitternacht:** Aufgaben, „Mein Tag“, Sterne und Termine laden sofort neu; wer „heute“ ansah, sieht danach den neuen Tag – ohne Neuladen.
- **Ruhigere Termine:** Der Zieh-Griff erscheint erst beim Ziehen. Ab drei gleichzeitigen Terminen eine Sammelkarte „3 Termine“ statt schmaler Streifen; antippen zeigt die Liste.
- **Aufgaben aufgeräumt:** Nach links wischen löscht (mit Rückgängig) – kein Mülleimer mehr in jeder Zeile; Löschen auch im Bearbeiten-Fenster. Unten in jeder Spalte „+ Aufgabe“ (Person vorgewählt) und „Mein Tag“ als Symbol. Titel ohne Silbentrennung.
- **Verpasste Erinnerungen:** Schlief der Kompass-Rechner, zählt Kompass die ausgefallenen Erinnerungen und meldet sie oben in den Einstellungen (Punkt am Zahnrad). Schläft der Mac von selbst ein, steht dort, wie man es abstellt.
- **Wand-iPad einrichten:** Beim ersten Start am Wand-iPad eine kurze Anleitung (Home-Bildschirm, Auto-Sperre, Geführter Zugriff, Laden, Eltern-PIN); später unter Einstellungen → Kinder → Wand-iPad → „Anleitung“.
- **„Tag“ heißt jetzt „Jetzt & gleich“** (iPad, Rechner): statt Stundenraster links groß, was gerade läuft – Titel, Personen, Ort, rote Restzeit mit Balken –, rechts, was heute noch kommt („in 20 Min.“, „in 5½ Std.“). Alles als Karten in der Farbe des Termins; Antippen öffnet ihn. Nichts läuft ⇒ „Gerade frei · Nächster Termin in …“. Andere Tage zeigen ihre Termine als Karten. Am iPhone bleibt die Tagesliste.
- **Urlaub gemeinsam:** Trägst du Urlaub ein und deine Partnerin danach für genau dieselben Tage, legt Kompass beides zu einem Eintrag „Urlaub gemeinsam“ mit euch beiden zusammen (Hinweis „Zum vorhandenen Urlaub dazugelegt“). Ein eigener Name wie „Ostsee“ bleibt. „Urlaub eintragen“ ist jetzt für einen selbst vorbelegt statt für die ganze Familie.
- **Aufgeräumte Kopfzeile (iPad, Rechner):** oben Uhr und Familienname, rechts Personen, Wetter, Suche und Einstellungen; darunter „Heute“, Tag/Woche/2 Wochen/Monat als Umschalter (ein Tipp statt Menü) und „‹ 30. Nov. – 6. Dez. · KW 49 ›“ mit den Pfeilen links und rechts vom Zeitraum. Alle Knöpfe 48 px hoch, flächig statt umrandet. iPad hochkant zeigt den Zeitraum kurz (30.11.–6.12.); am iPhone bleibt das Ansicht-Menü.
- **Letzter Stand bei Ausfall:** Schläft der Mac oder ist das WLAN weg, zeigt Kompass auf jedem Gerät weiter den zuletzt geladenen Stand – sofort beim Öffnen, mit Hinweis „Keine Verbindung zum Kompass-Rechner – Stand von 20:45 Uhr“. Vorsorglich hält jedes Gerät die Termine von einer Woche zurück bis zwei Monate voraus bereit, so geht auch Blättern. Logins, Sitzungen und Kalender-Links werden nie gemerkt; abgemeldet ⇒ gelöscht. Nebeneffekt: Die App erscheint beim Start schneller, und eine Woche innerhalb eines schon geladenen Monats steht sofort da.
- **Sanfte Übergänge im Kalender:** Blättern (Pfeile, Wischen, „Heute“) gleitet aus der passenden Richtung herein, Tag/Woche/Monat zoomt hinein bzw. heraus. Mit „Bewegung reduzieren“ (iPad-Bedienungshilfen) ohne Bewegung.
- **Neue Einrichtungen starten mit Design „Auto“** (nachts 20–7 Uhr dunkel). Bestehende behalten ihr Design.
- Hinweis „Keine Verbindung zum Kompass-Rechner – bitte später noch einmal“ statt „Fehler“, wenn Speichern ohne Verbindung scheitert.
- **Wichtige Nummern direkt bearbeiten:** Eltern tippen unter „Nummern“ einen Eintrag an – ändern oder löschen (mit Rückgängig). „Nummer eintragen“ und die Vorschläge (112, 110, 116 117) stehen oben. Der eigene Reiter in den Einstellungen entfällt.
- Nummern mit **Sprechzeiten** und **Adresse** (mehrzeilig).
- **Eigene Symbole:** Polizei 🚓, Feuerwehr 🚒, Rettungsdienst 🚑, Giftnotruf ☠️, Zahnarzt 🦷, Kita 🧸 … – automatisch aus dem Namen oder selbst gewählt.

### Behoben
- **Personenfoto hochladen** klappte nicht (der Browser blockierte es); jetzt geht es wieder, und Fotos lassen sich vorher zuschneiden.
- **Speichern bei fast voller Platte:** `db.json` wird immer vollständig geschrieben – vorher konnte sie in diesem Fall still abgeschnitten werden.
- **Nach einem Update:** Öffnet man Einstellungen, „Mein Tag“, Stundenplan oder Suche, bevor die Seite neu geladen hat, lädt sie jetzt sofort neu statt „Hier hat etwas nicht geklappt“ zu zeigen.
- **Zurückspielen mit Fotos:** Die bisherigen Fotos werden vorher nach `data/backups/vor-wiederherstellung-…-fotos` gelegt; kein altes Foto bleibt neben dem zurückgespielten liegen.
- **Sicherung stört Laden und Speichern nicht mehr:** Schlug beim Start die tägliche Sicherung fehl (Platte voll, Ordner gesperrt), wurde die heile `db.json` als „defekt“ beiseitegelegt und eine ältere Sicherung geladen. Jetzt landet der Fehler nur im Log.
- **Speicherfehler beenden den Dienst nicht mehr:** statt Absturz (und ggf. Neustart-Schleife) ein Eintrag im Log und ein neuer Versuch nach 30 Sekunden. `db.json` wird vor dem Ersetzen fest auf die Platte geschrieben (Strom weg ⇒ alte Datei bleibt heil).
- **Defekte `db.json` ohne Sicherung:** Kompass startet nicht mehr mit leerer Familie (die sonst auch die Kopie am zweiten Ort überschrieben hätte), sondern meldet den Fehler und nennt `npm run restore`.
- **Tagessicherung** wird erst vollständig in eine Zwischendatei kopiert – ein Abbruch (Platte voll) hinterlässt keine halbe Datei mehr, die den Tag als gesichert markiert.
- **Zurückspielen:** lehnt Sicherungen aus einer neueren Kompass-Version ab (Kompass würde sonst nicht mehr starten) und ersetzt `db.json` in einem Schritt.
- **Programmfehler im Browser** (z. B. „undefined is not an object“) werden wieder ans Server-Log gemeldet; nur Netzfehler bleiben außen vor.
- „Mein Tag“: ein Doppel-Tipp auf eine Aufgabenkarte hakte ab und gleich wieder auf – der Stern war weg. Jetzt zählt nur der erste Tipp (bewusst wieder aufhaken geht weiter).
- Belohnungen: ein Doppel-Tipp konnte zweimal einlösen (wenn die Sterne reichten).
- „Mein Tag“: „Klavier üben“, „Flöte üben“ usw. zeigen die Note 🎵 statt des Stifts ✏️.
- Einstellungen: Hinweistexte beginnen jetzt groß („Eigene Liste …“, „Oben neben der Uhr …“ usw.); eine Prüfung achtet darauf.
- Nummern: ein schneller Doppel-Tipp auf einen Vorschlag (z. B. „Polizei“) legte die Nummer doppelt an.
- Ein Zwischenstand der Prüfwerkzeuge war versehentlich im Projekt gelandet; eine Prüfung verhindert das jetzt.

### Geändert
- **Eine Zeitzone überall:** Der Server rechnet Termine, Erinnerungen und Tagwechsel durchgehend in der eingestellten Zeitzone (`TZ`) – auch wenn der Rechner anders eingestellt ist.
- **Kompass arbeitet sparsamer:** Der Kalender-Abruf schreibt `db.json` höchstens alle 10 Minuten statt bei jedem Abruf; die App zeichnet nicht mehr minütlich alles neu. Startpaket kleiner (134 → 128 KB), Datumstexte über die eingebauten Browser-Werkzeuge.
- **Mindestversion iPadOS 27** fürs Wand-iPad (siehe Anleitung „iPad als Wand-Display“). Zoom bleibt bewusst gesperrt.
- **Stärkere Schlüssel für Passwörter, Eltern-PIN und die Sicherung am zweiten Ort** (Werte nach OWASP: scrypt N=2^17, r=8, p=1 – viermal so aufwendig zu erraten wie bisher). Nichts zu tun: Bestehende Passwörter und die PIN gelten weiter und werden beim nächsten Anmelden bzw. Entsperren still umgestellt; neue Sicherungen nutzen sofort die stärkeren Werte, ältere lassen sich weiter mit `npm run restore` zurückspielen. Anmelden dauert dadurch einen kaum spürbaren Bruchteil einer Sekunde länger.
- **Kein Anruf-Knopf** mehr bei den Nummern (die Nummer steht groß da).
- **Einstellungen aufgeräumt** – weniger Reiter, Zusammengehöriges an einem Ort:
  - neuer Reiter **Kinder**: „Mein Tag“ (Stufen, Countdown, Belohnungen erscheinen nur, wenn „Mein Tag“ an ist), Belohnungen, Wand-iPad mit Eltern-PIN, Stundenpläne;
  - **Aufgaben** nur noch für die Tafel (Spalte „Alle“, Vorlagen, Aufräumen);
  - **Allgemein**: oben die Grundeinstellungen, darunter „Funktionen“ (Einkauf, Essen, Nummern, Urlaub, Wetter); den Wetter-Ort gibt es erst, wenn Wetter an ist;
  - **Anzeige**: „Für alle Geräte“ (Design der Familie, Ruhezeit) und „Nur dieses Gerät“ sauber getrennt;
  - **Verwaltung** (bei „Erweitert“) fasst Logins und Daten & Sicherung zusammen.
  - Aus Stundenplan, Nummern, Logins und Daten werden so 2 Reiter; ein gemerkter alter Reiter öffnet den neuen.
- Datenstand 27 (Nummern bekommen leere Sprechzeiten/Adresse; wird beim Update automatisch umgestellt).

## 0.2.0 – 2026-12-05

Projekt-Überprüfung: alle Bereiche durchgesehen; seit 0.1.0 viele neue Funktionen (unten).

### Fehler behoben
- Urlaubsansicht und Countdown: Urlaubs-Termine **mit Uhrzeit** (z. B. Abflug 0:30 Uhr) wurden einen Tag zu früh gezählt – jetzt zählt der Tag, wie er auf der Uhr steht.
- Update: Scheitert eine neue Version, nachdem sie den Datenstand schon umgestellt hat, startete die alte Version beim automatischen Zurückgehen nicht mehr („Daten aus einer neueren Version“). Jetzt wird dabei die Kopie von vor dem Update zurückgelegt. (Greift ab dem übernächsten Update – das laufende Update nutzt noch das bisherige Skript.)
- Suche: Escape schließt sie jetzt (wie alle anderen Fenster); für VoiceOver ein richtiges Fenster. Schließen-Knopf 44 px.
- Kleine Knöpfe (Termin „+“ im Tageskopf, Papierkorb, Auswahl-Chips, Abhaken in schmalen Spalten) haben jetzt mindestens 44 px Tippfläche – sie sehen gleich aus, sind aber leichter zu treffen.
- „Rückgängig“-Hinweise lagen hinter „Mein Tag“ und waren dort nicht zu sehen (z. B. nach dem Einlösen) – jetzt über allen Fenstern.
- Online-Kalender: Nach dem Öffnen eines größeren Zeitraums (Urlaubsansicht, weit vorgeblätterter Monat) meldete der Minuten-Abgleich jedes Mal eine Änderung – alle Geräte luden neu, Google & Co. wurden ständig für den ganzen Zeitraum gefragt. Der Abgleich vergleicht jetzt nur mit seinem eigenen letzten Stand; echte Änderungen erscheinen sofort.

### Neu
- **Urlaubstage je Elternteil** (Urlaubsansicht): Jahresanspruch eintragen ⇒ „15 von 30 verplant · noch 15“ je Jahr. Gezählt werden Arbeitstage (ohne Wochenende/Feiertage) mit eigenem oder Familien-Urlaub; Überlappungen nur einmal.
- **A/B-Wochen im Stundenplan**: Schalter beim Bearbeiten, beide Wochen eintragen, „Diese Woche ist eine A-/B-Woche“ – die Ansicht zeigt jede Woche den passenden Plan mit Kennzeichen „A-Woche“/„B-Woche“.
- **Countdown für Vorfreude** in „Mein Tag“: „noch 5-mal schlafen“ (bis eine Woche als Monde zum Zählen) bis Urlaub, Geburtstag oder Ferienbeginn; wird mit vorgelesen. Abschaltbar unter Einstellungen → Aufgaben.
- **Eltern-PIN fürs Wand-iPad** (Einstellungen → Allgemein → „Wand-iPad (Kinder)“, am eigenen Gerät festlegen): Kinder dürfen dort abhaken, „Mein Tag“ benutzen und Belohnungen einlösen. Termine anlegen, ändern oder löschen, Aufgaben ändern und alle Einstellungen außer „Anzeige“ fragen nach der PIN – danach 2 Minuten Eltern-Modus (oben „🔓 1:59 · Sperren“). Tastenfeld jedes Mal anders angeordnet, Durchprobieren wird gebremst, der Server prüft mit. Schalter „Kinder dürfen anlegen“ (anfangs aus) für später, wenn das Kind lesen und schreiben kann.
- Fenster haben jetzt einen Namen für VoiceOver; Schließen-Knopf 44 px.
- **Belohnungen für Sterne** (Einstellungen → Aufgaben, anfangs aus): Eltern legen fest, was wie viele Sterne kostet – mit Vorschlägen (länger aufbleiben, Eis, Spielzeit, Lieblingsessen, Filmabend, Übernachtung, Ausflug). Kinder lösen in „Mein Tag“ ein; „Rückgängig“ bei Vertippen (am Wand-iPad 10 Minuten lang). Eltern sehen Eingelöstes und haken es als erfüllt ab. Die Stufen zählen weiter alle gesammelten Sterne.
- **Wichtige Nummern** (Einstellungen → Allgemein, anfangs aus): Ärzte, Schule & Kita, Notfall mit großem Anruf-Knopf – für alle sichtbar, auch am Wand-iPad. Eltern pflegen sie im neuen Reiter „Nummern“ (Vorschläge: 112, 110, 116 117). Löschen mit Rückgängig.
- **Einkaufsliste** mit eigenem Schalter, unabhängig vom Essensplaner (wer den Essensplaner an hatte, behält sie).
- **„Mein Tag“ liest vor**: Lautsprecher-Knopf oben liest die offenen Aufgaben (mit Uhrzeit) vor – eingebaute Sprachausgabe, nichts geht nach draußen.
- **Urlaub direkt im Jahr eintragen**: ersten und letzten Tag antippen ⇒ Urlaub-Formular.
- **iPhone-Leiste**: höchstens vier Bereiche plus „Mehr“ – nichts mehr abgeschnitten; Stundenplan heißt dort „Schule“, Urlaub/Nummern/Essen stehen unter „Mehr“.
- **Urlaubsansicht** (Einstellungen → Allgemein, anfangs aus): zwölf Monate auf einen Blick – gemeinsame und eigene Urlaube, Schulferien, Feiertage, Geburtstage; blättern um ein Jahr. Rechts Tipps zum Planen: Brückentage („1 Urlaubstag ⇒ 4 Tage frei“, mit Hinweis, wenn die Kinder ohnehin Ferien haben), Schulferien noch ohne Urlaub, verplante Urlaubstage – jeweils mit einem Tipp als Urlaub eintragen (Eltern). Urlaub = Termin mit dem neuen Häkchen „Urlaub“ (unter „Mehr“) oder Ganztags-Termin mit „Urlaub“ im Titel (auch aus Google & Co.).
- Termine lassen sich für bis zu 400 Tage am Stück abfragen (vorher 100) – für den Jahresüberblick.
- **Aufgaben „an Schultagen“**: neue Wiederholung neben täglich/wöchentlich/monatlich – Montag bis Freitag, aber nicht an Feiertagen und in den Schulferien (der eingestellten Länder). Erscheint dann nicht in „Mein Tag“ und erinnert nicht. Vorlagen „Schulranzen packen“ und „Hausaufgaben“ nutzen sie. Bestehende Aufgaben bleiben, wie sie sind (umstellen: Aufgabe antippen → Wiederholen).
- **Ein Jahr aus Kindersicht** (Simulation, danach umgesetzt):
  - **Stufen** reichen jetzt über gut ein Jahr (12 Stufen bis 1.500 Sterne, etwa monatlich eine) und gehen danach endlos weiter („Weltentdecker 2“, „3“ …). Bisher war nach rund einem Monat Schluss. Bisherige Grenzen bleiben – niemand wird zurückgestuft.
  - **Sterne**: Am Wand-iPad selbst angelegte Aufgaben geben erst ab morgen Sterne („⭐ ab morgen“ auf der Karte). Aufgaben **für alle** stehen in „Mein Tag“ und geben dem Kind, das sie abhakt, einen Stern.
  - **„Mein Tag“**: oben nur noch eine große Zahl (alle Sterne); die Woche als kleine Sterne-Reihe. Am Wand-iPad direkt aus der Leiste erreichbar (mehrere Kinder ⇒ Gesichter zur Wahl).
  - **Am Wand-iPad** lassen sich Termine nicht mehr versehentlich ziehen (öffnen und bewusst ändern geht weiter).
- **Aufgaben am iPad**: In schmalen Spalten steht „Mein Tag“ in eigener Zeile – Name und „x von y erledigt“ bleiben lesbar.
- **Neu-Knopf** in Messing statt Rot (Rot nur für Heute/Jetzt).
- **Personen oben**: „Alle“ ist hervorgehoben, solange niemand gefiltert ist; gewählte Personen bekommen einen Haken, ausgeblendete werden grau. Sind alle Personen einzeln gewählt, springt es zurück auf „Alle“.
- **Überschneidungen**: kein Warnzeichen mehr am Termin (nur der dezente Rand); der Hinweis steht weiter im geöffneten Termin.
- **Sicherung am zweiten Ort** wird erst vollständig in eine Zwischendatei geschrieben und dann umbenannt – ein Absturz mittendrin beschädigt die Tageskopie nicht mehr.
- **Datenschutz**: Karte im Termin jetzt standardmäßig aus; neuer Schalter „Wetter anzeigen“ (bei neuer Einrichtung aus, bestehende Installationen behalten das Wetter); README listet alles, was nach draußen geht. SECURITY.md vervollständigt.
- **Sicherheit**: Kurzbefehl-Schlüssel verfallen nach einem Jahr ohne Benutzung; `/api/health` zeigt Version/Stand nur angemeldet; Sicherung am zweiten Ort rechnet im Hintergrund.
- **Versionsanzeige** in den Einstellungen: „Version 0.1 (Commit) vom Datum“.
- **Gemeinsamer Vertrag App ↔ Server**: Die App bezieht Eingaben und Antworten jeder Route als Typen direkt vom Server (Hono RPC, keine neue Abhängigkeit); **zentrale Eingabeprüfung** je Route (`server/validate.ts`). Fand beim Umbau u. a.: „Geburtstag löschen“ hätte mit der neuen Prüfung nicht mehr funktioniert – jetzt mit Test abgesichert. Fehler kommen immer als `{error}` (auch bei kaputtem JSON).
- **Bildvergleich**: Woche, Monat, iPhone-Liste, Aufgaben und Einstellungen werden bei jeder Änderung automatisch mit Referenzbildern verglichen (streng, je Umgebung eigene Bilder; Ablauf „Referenzbilder“ in GitHub).
- **Oberflächen-Tests je Bereich** (Kalender, Aufgaben, Einstellungen, Stundenplan, App, Wand-Display), jede Datei startet mit frischen Daten.
- **Schnellerer Start**: Einstellungen, Stundenplan, Essensplaner, „Mein Tag“, Suche und Ersteinrichtung laden erst beim Öffnen (Startpaket ~20 % kleiner); offline geht weiterhin alles.
- **Update mit Rückweg**: Klappt `npm run update` nicht (Installieren, Bauen, Start), kehrt es automatisch zur vorherigen Version zurück und startet sie wieder.
- **Sicherung am zweiten Ort**: täglich verschlüsselt (z. B. iCloud Drive, USB-Stick), Stand unter Einstellungen → Daten, Hinweis bei Problemen; Zurückspielen mit `npm run restore`. Server-Protokoll wird bei jedem Neustart auf 5 MB begrenzt.
- Beförderung wird für alle Geräte nur einmal gefeiert; gelöschte Personen nehmen ihre Sterne mit. Kartenbilder bleiben nach einem Neustart erhalten (`data/tiles`), Hinweis „© OpenStreetMap-Mitwirkende“ ohne Link.
- **Karte im Termin**: Termine mit Ort zeigen eine kleine Karte, ohne die App zu verlassen. Ort und Kartenbilder kommen von OpenStreetMap über den eigenen Server (nur beim Öffnen, max. 1 Anfrage/s, gespeichert). Abschaltbar unter Einstellungen → Kalender.
- **Vorlagen für Aufgaben**: übliche Aufgaben (Zähne putzen, Bett machen, Müll …) mit einem Tipp hinzufügen – unter jeder Spalte und bei „Mein Tag“; Kinder sehen ihre Vorlagen zuerst.
- **Stufen für Kinder**: mit gesammelten Sternen vom Entdecker 🧭 bis zum Weltentdecker 🌍 befördert werden, mit Feier beim Aufstieg. Vorlagen und Stufen einzeln abschaltbar (Einstellungen → Aufgaben).
- **Überlappende Termine**: Beginnt ein Termin deutlich später, liegt er in voller Breite über dem laufenden, statt beide auf halbe Breite zu quetschen; freie Spalten daneben werden mitgenutzt.
- **„Erweitert“** in den Einstellungen ist anfangs aus (auch am Mac); einmal eingeschaltet bleibt es auf dem Gerät an.
- **Listen**: To-Do nutzt die ganze Breite; mit Einkaufsliste je die Hälfte.
- **Einstellungen** öffnen mit dem zuletzt benutzten Reiter (je Gerät).
- **App-Icon** zeigt jetzt die Kompassrose.
- **Größe im Kalender**: „Normal“ ist jetzt so dicht wie bisher „Kompakt“; „Kompakt“ zeigt noch mehr Stunden (ganzer Tag auf dem iPad). „Groß“ unverändert.
- **Einstellungen je Bereich**: neue Reiter Aufgaben, Kalender (Anzeige + Feiertage/Schulferien) und Stundenplan; „Allgemein“ für Eltern immer sichtbar, „Erweitert“ blendet nur noch Logins und Daten ein.
- **Spalte „Alle“** bei Aufgaben abschaltbar (Einstellungen → Aufgaben), ebenso der Knopf „Mein Tag“.
- Termine über Mitternacht zeigen im Raster „ab 15:00“ bzw. „bis 13:00“ statt „15:00 – 13:00“; im Termin „Do. 3.12., 15:00 – Fr. 4.12., 13:00 Uhr“.
- Warnzeichen am Termin = Überschneidung derselben Person; der Termin (auch aus Google & Co.) erklärt jetzt, mit was.
- Erinnerungen „Meine“ umfassen jetzt auch Termine und Aufgaben der Kinder (sie haben kein eigenes Handy-Login).
- „Mein Tag“ zeigt wöchentliche/monatliche Aufgaben nur an ihrem Tag; Escape schließt Fenster und „Mein Tag“.
- „Rückgängig“ nach kurzem App-Wechsel stellt Aufgaben/Termine wieder her, statt nichts zu tun.
- **Wochenvorschau**: Uhrzeit einstellbar (Erinnerungen → Wochenvorschau).
- **Mitteilung antippen** öffnet die passende Seite, auch wenn Kompass schon offen ist.
- Wischen im Kalender läuft flüssiger (kein Neuzeichnen pro Fingerbewegung).
- **Mein Tag** für Kinder (Aufgaben → „Mein Tag“): große Bildkarten zum Abhaken, nach Tageszeit, Sterne der Woche.
- **Aufgaben mit Erinnerung**: Aufgabe antippen ⇒ bearbeiten; „Erinnern“ mit Uhrzeit (und Datum/Wochentag/Tag im Monat). Kommt, solange offen.
- **Wochenvorschau** Sonntag 18 Uhr aufs Handy (abschaltbar unter Erinnerungen).
- **Ruhemodus nachts** (22–6 Uhr, Wand-Display): große gedimmte Uhr + nächster Termin, Tippen weckt.
- **Kompass aufs Handy**: QR-Code und Schritte unter Einstellungen → Konto.
- **Hinweis bei Problemen**: Kalender lädt seit Stunden nicht oder Zugang abgelaufen ⇒ Punkt am Zahnrad, Hinweis mit „Neu verbinden“.
- **Termine ziehen**: lange halten und verschieben, am unteren Rand die Dauer ändern – mit „Rückgängig“.
- **Überschneidungen**: Hinweis im Formular, Messing-Rand in der Woche.
- **Termin-Formular**: oben nur Was/Für wen/Wann, Rest unter „Mehr“ (mit Kurzfassung); neue Beginnzeit behält die Dauer.
- **Rückgängig überall gleich**: Löschen blendet aus und löscht nach 6 s – auch Aufgaben behalten ihren Erledigt-Status; Wischen blättert mit Rückmeldung.
- **Einstellungen aufgeräumt**:
  - An/Aus überall als Schalter mit größerer Tippfläche.
  - Keine doppelten Schalter mehr: „Für die ganze Familie“ erscheint unter Anzeige nur ohne „Erweitert“.
  - Auto-Design-Zeiten stehen jetzt beim Design; Zeitspannen lesen sich als „von 6 bis 22 Uhr“.
  - Am iPhone steht eine Auswahl mit vielen Optionen in einer Reihe über die volle Breite.
  - Konto: „Abmelden“ ganz unten, API-Schlüssel nur unter „Erweitert“.
  - Daten: Hinweis auf die automatischen Sicherungen.
  - Auswahlknöpfe mind. 44 px hoch; „Abmelden“ am iPad nicht mehr bildschirmbreit; „Erledigtes aufräumen nach [7] Tagen“.
  - Fenster, Menüs und Meldungen liegen immer über der ganzen Seite (nicht in einer Karte eingeklemmt).
- **Kalender, Aufgaben, Stundenplan**:
  - Kurze Termine einzeilig („13:00 Titel“) statt abgeschnittener Uhrzeiten; sehr schmale Termine zeigen nur den Titel.
  - Wochentag und Datum stehen zusammen.
  - Aufgaben: alle vier Spalten passen aufs iPad, Wörter werden seltener getrennt.
  - Stundenplan: bei wenigen Stunden keine riesigen Kästen mehr.
- Einstellungen zeigen unten **Version und Git-Stand** (z. B. „Stand f225630 vom 4.12.2026“). Läuft der Server mit einem anderen Stand als die App (Update nicht durchgelaufen oder alte App im Zwischenspeicher), erscheint ein Hinweis mit „Neu laden“.
- **Erinnerungen aufs iPhone**: Mitteilung kurz vor Terminen (zum Beginn bis 2 Std. vorher), auch wenn Kompass geschlossen ist. Einschalten pro Gerät unter Einstellungen → Konto; „Meine“ (eigene + Familie) oder „Alle“. Ohne Zusatzdienst: der Mac verschickt sie selbst (Web-Push, iOS ab 16.4, App vom Home-Bildschirm, https nötig).
  Ein abgemeldetes Gerät (Abmelden, Passwort geändert) bekommt keine Erinnerungen mehr; anderswo entfernte Geräte zeigen „Ausgeschaltet“; Entfernen mit „Rückgängig“.
- Monat/2 Wochen zeigen die **Kalenderwoche** im Montag jeder Zeile (Einstellung „Kalenderwochen anzeigen“ unter Allgemein; am iPhone nur die Zahl).
- **Bildschirm wachhalten** ist jetzt ein An/Aus-Schalter pro Gerät (Einstellungen → Anzeige); vorher ließ es sich nicht ausschalten und wurde bei jedem Öffnen wieder aktiv.
- Dienst-Neustart (Update/`service:install`) wartet, bis macOS den alten Dienst wirklich beendet hat, und versucht die Anmeldung bis zu 5-mal – vorher konnte er mit „Bootstrap failed: 5: Input/output error“ abbrechen.
- **Tagesansicht** (iPad: Zeitraster über die ganze Breite, iPhone: Tagesliste); Tippen auf einen Tag im Monat öffnet ihn.
- Monat/2 Wochen: **mehrtägige Termine als durchgehender Balken** (Ferien, Urlaub) statt eines Eintrags pro Tag.
- Schulferien mehrerer Länder: **ein Eintrag pro Zeitraum**; Länder-Kürzel nur, wenn nicht alle gewählten Länder frei haben (vorher z. B. „Herbstferien (BE)“ und „Herbstferien (BB, HH)“ am selben Tag).
- Stundenplan **nur für Kinder** – Personen mit Eltern-Login oder ab 18 bekommen keinen angeboten (Server prüft mit).
- **Einkaufsliste** nur noch mit aktivem Essensplaner (Einstellungen → Allgemein); Einträge bleiben erhalten.
- `npm run update` setzt eine von npm umgeschriebene `package-lock.json` selbst zurück und installiert mit `npm ci` (verändert sie nicht mehr) – kein Abbruch „Dateien geändert“ mehr.
- **Stundenplan „gilt ab“**: Plan schon vor der Einschulung oder fürs nächste Schuljahr anlegen. Bis zum Start zeigt Kompass „gilt ab …“ mit Sprung zum Schulstart; danach automatisch der richtige Plan je Woche. Bis zu 3 Pläne pro Kind, „Neuer Plan ab …“ als Kopie des aktuellen.
- **Geburtsdatum an der Person**: Alter in den Einstellungen, Geburtstag jedes Jahr automatisch im Kalender („🎂 Name wird 6“, 29.02. → 28.02.). Datenstand 10.
- Serien (z. B. Training, AG) können **in den Schulferien pausieren** – Schalter im Termin, sobald „Wiederholen“ gewählt ist. Spart das Auslassen jedes einzelnen Ferientermins.
- Aufgaben auch **monatlich** wiederkehrend (z. B. Filter wechseln) – wieder offen am Monatsersten.
- Einkaufsliste: ein Artikel, der schon offen draufsteht, wird nicht doppelt eingetragen („steht schon auf der Liste“).
- Wer ist dabei? Gesichter stehen bei gemeinsamen Terminen jetzt direkt unter dem Titel – auch bei langen Terminen sichtbar.
- `npm run update`: holt, installiert, baut, startet den Dienst neu und prüft, dass wirklich die neue Version antwortet (`/api/health` meldet dafür die Startzeit). Klare Meldungen bei Problemen.
- Kopfzeile zeigt nur noch den aktuellen Zeitraum (keine Vorschau-Wochen mehr); geblättert wird mit den Pfeilen.
- Stundenplan: kein „Weiteres Kind“-Knopf mehr – nur Personen mit Plan erscheinen. Neuer Plan: Einstellungen → Familie → Person → „Stundenplan anlegen“.
- Tests „von allen Seiten“: Rechte-Matrix für jede Route und Rolle, feindliche Eingaben an jede Route, SSRF-Schreibweisen, Live-Updates, Nutzerverwaltung, Export; Mindest-Abdeckung in `npm run check` (Zeilen 80 % → 93 %).
- Gemeinsame Termine (ab zwei Personen) zeigen Foto bzw. Emoji aller Beteiligten – in Woche, 2 Wochen und Monat (iPhone-Monat: ausgeblendet, zu schmal). Termine einer Person tragen nur ihre Farbe, ohne Kürzel oder Gesicht (ruhiger). Farbe gemeinsamer Termine = erste Person.

### Geändert
- Fehlermeldungen durchgehend auf Deutsch mit Umlauten (z. B. „Rolle ungültig“ statt „ungueltig“, „Nicht angemeldet“ statt „unauthorized“).
- Jede Server-Datei beginnt mit einer Zeile, wofür sie da ist.
- Datenstand 9 (neue Felder; ältere Kompass-Versionen starten damit bewusst nicht).

### Sicherheit
- Kalender-Links/CalDAV: private Adressen in versteckter IPv6-Schreibweise (z. B. `[::ffff:127.0.0.1]`, NAT64, 6to4, Teredo) und weitere interne Bereiche werden jetzt erkannt und blockiert.
- Wand-Display kann Aufgaben auch am Server vorbei nicht mehr löschen (vorher nur in der Oberfläche gesperrt).
- Texteingaben ohne unsichtbare Steuer-/Schreibrichtungszeichen (Namen ließen sich sonst optisch fälschen).
- Konto umhängen beachtet das Limit von 5 Kalendern pro Person.

## 0.1.0 – 2026-12-04

Erste gezählte Version: Architektur-Überprüfung (Sicherheit, Betrieb, Aktualität).

### Neu
- Tägliche automatische Sicherung von `db.json` (14 Tage) und Sicherung vor jedem Datenstand-Update; defekte Datei → neueste lesbare Sicherung wird geladen.
- `GET /api/health` für Docker-HEALTHCHECK und `npm run service:status`.

### Geändert
- Node 26 LTS empfohlen (mindestens 22.18). Server läuft mit Nodes eingebautem TypeScript – `tsx` entfällt.
- `.env` wird von Node selbst gelesen (Anführungszeichen und Kommentare erlaubt).
- React & Co. nur noch Build-Werkzeuge: kleineres Server-/Docker-Image.
- CI: Node 22 und 26, `npm audit`, Docker-Image-Test; Actions auf feste Commits gepinnt.

### Sicherheit
- `.dockerignore`: Familiendaten und `.env` gelangen nie ins Docker-Image.
- Größenlimit für Anfragen (256 KB, Fotos 2 MB), auch bei gestreamten Anfragen.
- HSTS unter HTTPS, `Cross-Origin-Resource-Policy`.
- Docker-Container nur lesbar, ohne Zusatzrechte.
- Server startet nicht mit Daten einer neueren Version (kein stiller Datenverlust bei Downgrade).
