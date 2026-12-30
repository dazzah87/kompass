# Bereich „Musik“: Player mit Radio, Plex und AirPlay

„Musik“ ist anfangs aus. Einschalten: Einstellungen → Funktionen → **Musik**. Das Radio (rbb24 Inforadio,
radioeins, JAM FM, 94,3 rs2) spielt sofort auf dem Gerät, auf dem man es antippt – dafür braucht es keine Verbindung
und keine Zugangsdaten.

## Läuft gerade

Schickt der Sender Interpret und Titel im Stream mit (ICY-Angaben), steht beides unter dem Sendernamen. Der Browser kommt an
diese Angaben nicht heran, deshalb fragt der Kompass-Rechner: Er öffnet den Stream kurz, liest bis zur ersten Angabe mit
Titel (leere Angaben am Anfang überspringt er, höchstens 8 s) und schließt ihn wieder (höchstens alle 20 s je Sender, nur solange irgendwo dieser Sender läuft). Sagt der Sender nichts
(Wortbeiträge, Nachrichten) oder nur seinen Namen, bleibt die Zeile leer.

Manche Sender nennen das Lied im Stream nicht zuverlässig, es steht aber auf ihrer Webseite. Für sie trägt `shared/addons/music/home.ts` eine
`playlist`-Seite ein (bisher radioeins: `now_on_air.html` mit `artist`/`songtitle`); die fragt der Kompass-Rechner zuerst und
nimmt die Stream-Angaben nur, wenn dort nichts steht. Neue Sender mit eigener Titelseite brauchen dafür nur diesen Eintrag,
solange die Seite dasselbe Format hat. 94,3 rs2 schreibt in den Stream nur seinen Slogan („Berlins beste Musik“, als
`slogans` eingetragen, zählt als „nichts“); dort liest der Kompass-Rechner Interpret und Titel von der Startseite, wo sie
hinter „Liveradio“ stehen (`live`). JAM FM schickt zwischen den Liedern nur „JAM FM Berlin“ (als `slogans` eingetragen); Kompass liest den Stream dann weiter, bis eine echte Angabe kommt. Sein Server beendet Kopfzeilen nur mit `\n`, deshalb liest `server/addons/music/icy.ts` mit `insecureHTTPParser`. Die Titelliste der JAM-FM-Startseite hinkt ein bis zwei Stunden hinterher und taugt dafür nicht. Baut der Sender seine Seite um, bleibt die Zeile leer statt Falsches zu zeigen.

## Kurz gemeldet (Nachrichtensender)

Läuft rbb24 Inforadio und ist im Regal der Reiter Radio offen, steht rechts unter den Sendern (am iPhone unter dem Regal)
**Kurz gemeldet**: ein Protokoll dessen, was im Radio gerade gesprochen wurde. Je Thema ein Eintrag mit Uhrzeit (seit wann die Meldung da ist; schlichter Text, keine Pille – nicht antippbar), das neueste
oben, höchstens 20 – ältere fallen heraus. Das oberste trägt rechts ein rotes „Live“, solange es läuft. Überschrift des Eintrags
ist die passendste Meldung dazu (eine, egal ob tagesschau oder rbb24), darunter ihr Kurztext und die Quelle (ohne zweite Uhrzeit) – kein
Link nach außen, keine Stichworte doppelt. Die gehörten Stichworte selbst zeigt Kompass nie (die Spracherkennung versteht Wörter oft falsch): ohne Meldung steht beim laufenden Thema nur „Kompass sucht die Meldung dazu …“, ältere Themen ohne Meldung fallen weg. Ein Beitrag sammelt seine Stichwörter, solange es noch um dasselbe geht. Eine Meldung passt erst, wenn mehrere verschiedene gehörte Stichworte darin vorkommen, eins davon in der Überschrift; Allerweltswörter zählen nicht. Bei einem Interview zeigt die Karte also, was über die Person oder das Thema gemeldet wurde. Allgemeine Meldungen
und die Schlagzeilen, die der Sender in seiner Themenzeile im Stream mitschickt, zeigt Kompass **nicht** – nur Gehörtes.

**Spickzettel:** Der Server gibt der Spracherkennung die 40 auffälligsten Namen und Begriffe aus den aktuellen Schlagzeilen mit (faster-whisper `hotwords`, per Zeile über stdin an `scripts/listen.py`); sie verhört sie dann seltener und erfindet sie nicht dazu (geprüft mit fremdem Text). Die Regeln des Abgleichs (unscharfe Wörter, Allerweltswörter, wie viele Treffer nötig sind) stehen mit Begründung im Code (`shared/addons/news/news.ts`, Füllwörter `shared/addons/news/heard.ts`) und sind durch Tests belegt – hier stehen bewusst keine Zahlen, sie ändern sich beim Nachschärfen. Hat ein Eintrag seine Meldung, wird nicht weitergesucht; jede Meldung steht nur bei einem Eintrag, und die Karte zeigt die Zeit, seit der sie da ist.

**Zuordnen nach dem Sinn:** Welche Meldung zum Gehörten passt, entscheidet ein kleines Sprachmodell auf dem Server (multilingual-e5-small, MIT; `scripts/sense.py`, gestartet von `server/addons/news/sense.ts`, Abgleich `server/addons/news/newsSense.ts`, Regeln `shared/addons/news/sense.ts`). Es macht aus den letzten ~20 s Gehörtem, aus dem ganzen bisherigen Beitrag (ab Beginn des Themas, höchstens 60 s; `topicText`) und aus jeder Meldung (Überschrift und Kurztext) einen „Sinn-Fingerabdruck“ und nimmt die ähnlichste Meldung – aber nur, wenn sie klar vor der nächstbesten zu einem anderen Thema liegt (bei Reportagen ohne Meldung liegen alle dicht beisammen). Ein Treffer aus einem der beiden Texte zählt: das zuletzt Gehörte ist kurz nach einem Themenwechsel schnell, der ganze Beitrag sicherer, sobald mehr gesagt wurde; ein neues Thema beginnt ohne Reste vom alten. Steht eine Meldung schon auf der Karte, kommt keine zweite zur selben Geschichte (Meldungen untereinander ≥ 0,91 ähnlich, `SAME_STORY`); Wetterberichte werden nie Karte, und solange gerade der Wetterbericht läuft (zwei Wetterangaben wie „6 Grad“ oder „Temperaturen“ in den letzten ~20 s, `heardWeather`), kommt gar keine. Beide bleiben aber im Vergleich, damit bei einem weiteren Beitrag zur selben Geschichte keine falsche Meldung nach vorn rückt. So passt „Freihandelszone · Indien“ zu „EU und Indien einigen sich auf Handelspakt“, ohne dass Wörter gleich sein müssen. Die Fingerabdrücke der Meldungen werden einmal gerechnet und bleiben im Speicher; das Modell läuft nur, solange die Karte fragt. Ist es nicht eingerichtet oder gestört, ordnet Kompass wie früher nach gemeinsamen Stichwörtern zu (`matchTopic`).

**Nachschärfen:** Was gehört, gefunden und verworfen wurde, steht im Server-Protokoll – auf dem Server `sudo grep Gehört /var/log/kompass/server.log | tail -50` (je Thema „Gehört: …“, dann „… mit Meldung: … → Überschrift“ oder „… ohne Meldung: … (am nächsten: …)“; „Kurztext: …“ nennt gehörte Wörter, die nur im Kurztext der Meldung standen – der Kurztext selbst kommt nicht ins Protokoll; war die Suche bei tagesschau gestört, steht „(Suche gestört)“ dahinter – dann sagt die Zeile nichts über die Stichwörter; beim Sinn-Vergleich stehen „Sinn 0.87, Vorsprung 0.07“ am Treffer bzw. „Sinn am nächsten: …“ beim Verwerfen – damit lassen sich die Schwellen in `shared/addons/news/sense.ts` einstellen). Genauer geht es mit der **Mitschrift** (`server/addons/news/mitschrift.ts`): je erkanntem Radiotext (zuletzt Gehörtes und Beitrag, mit Beginn des Themas – daraus ergibt sich die Wartezeit bis zur Meldung) die drei ähnlichsten Meldungen mit Wert, Vorsprung und Entscheidung, dazu die Meldungslisten, wenn sie sich ändern – je Tag eine Datei in `mitschrift/` im Datenordner (`DATA_DIR`) auf dem Server, 7 Tage lang, nur Radiotext und öffentliche Meldungen (Überschrift mit Kurztext). Abholen als Admin im Browser: `https://<Kompass-Adresse>/api/home/mitschrift` (heute und gestern als Download) und die Datei Claude geben; damit lässt sich jede Änderung gegen echte Mitschriften durchrechnen. Jede eindeutig richtige oder falsche Zeile kommt mit „+“ oder „-“ nach `shared/addons/news/news-cases.txt`; `shared/addons/news/news-cases.test.ts` prüft jede Änderung am Wortabgleich gegen alle diese Fälle (Zeilen mit „Sinn“ gehören nicht dorthin).

**Mithören:** Der Kompass-Rechner hört Inforadio selbst mit, solange jemand die Karte offen hat (`server/addons/news/listen.ts`
startet `scripts/listen.py`; nach 90 s ohne Abruf ist Schluss). Die Spracherkennung (faster-whisper, Modell „small“ – genauere schafft die Seedbox nicht in Echtzeit, gemessen am 16.12.2026 je 10-s-Stück: small 5,8 s, medium 29,9 s, large-v3-turbo 48,7 s) läuft
nur auf diesem Rechner. Unklare Stellen versucht sie höchstens ein zweites Mal, sonst fielen die nächsten Stücke weg; Text, der sich nur noch wiederholt, wird verworfen (`recognize` in `scripts/listen.py`). Parakeet v3 (NVIDIA) lief am 29.12.2026 eine halbe Stunde zum Vergleich mit: schneller und vollständiger, aber nicht mehr richtige Karten und ohne Spickzettel – deshalb bleibt Whisper. Die Erkennung schreibt alle 10 Sekunden mit, was gesagt wurde (das Thema kommt aus den letzten 20 Sekunden,
die Karte fragt dann alle 5 Sekunden nach); nichts davon wird gespeichert, nur die letzten
3 Minuten liegen im Speicher. Aus dem Text werden die auffälligsten Hauptwörter zum Thema, etwa „Landwirte · Sternfahrt ·
Traktoren“ (`shared/addons/news/heard.ts`) – auch für jede einzelne Meldung in den Nachrichten. Werbung und Musik ergeben meist keine
zwei Stichwörter und damit kein Thema. Im Kopf der Karte steht der Zustand (am iPhone in eigener Zeile unter der Überschrift): „Erkennt Themen“, „Erkennung startet …“, „Erkennung
gestört“ (neuer Versuch nach 0,5 bis 30 Minuten, Meldung im Log höchstens einmal je Stunde) oder „Erkennung aus“ (nicht
eingerichtet – `kompass-update`); ohne Mithören kommt nichts Neues dazu. Eingerichtet wird es von `kompass-update`
(`scripts/whisper.sh`: Pakete von PyPI und die Modelle von Hugging Face, alles mit festem Prüfwert, nach `.whisper/`,
etwa 0,6 GB).

Zu jedem Thema sucht der Kompass-Rechner bei der öffentlichen tagesschau-Schnittstelle (`tagesschau.de/api2u`,
[Beschreibung](https://github.com/bundesAPI/tagesschau-api)) nach je zwei der längsten Stichwörter zusammen (ein falsch verstandenes Wort verdirbt so nicht jede Suche) und gleicht mit den
neuesten Meldungen von rbb24 (RSS) und tagesschau (RSS, bundesweit, Berlin/Brandenburg und je Ressort: Inland, Ausland, Wirtschaft, Sport, Wissen) ab. Findet sich nichts,
sucht Kompass weiter (Meldungen erscheinen oft erst nach dem Beitrag); ein Thema ohne Meldung fällt nach 3 Minuten heraus.

Robust (`server/addons/news/newsSources.ts`): Jede Quelle wird für sich geholt (höchstens alle 3 Minuten, nur solange jemand den
Sender hört, Zeitgrenze 8 s). Klappt eine nicht oder kommt Unbrauchbares, bleibt ihr letzter guter Stand bis zu 30 Minuten,
und nach 30 s versucht Kompass es neu. Oben in der Karte steht „Stand 23:20“; kam 10 Minuten lang nichts Frisches, steht dort
„Nicht aktuell“. Die App fragt alle 15 s nach, bei einem Themenwechsel sofort. Protokoll und Quellen bleiben nur im Speicher
(rbb erlaubt die Nutzung, nicht das Archivieren) – Ausnahme ist die Mitschrift zum Nachschärfen (siehe oben, 7 Tage, bewusst so entschieden am 17.12.2026); nach einem Neustart beginnt das Protokoll leer. Störungen stehen einmal je
Quelle und Stunde im Server-Protokoll (`grep Meldungen /var/log/kompass/server.log`).

## Ein Player: Bühne und Regal

Am iPad steht links die **Bühne**: großes Cover (beim Radio das Senderlogo), was läuft, ein Schild mit der Quelle („Radio“
oder „Plex“), Zurück, Abspielen/Pause, Weiter, Stopp, Lautstärke und AirPlay. Der Hintergrund nimmt leicht die Hauptfarbe des
Covers bzw. Senderlogos an (`imageTint` in `src/addons/music/lib/logoFill.ts`). Rechts steht das **Regal** mit den Reitern Radio · Alben · Interpreten und einer Suche. Ohne Plex gibt es nur das Radio: Die Sender füllen dann das Regal groß und mit Namen, am iPhone in zwei Spalten (`src/styles/home-radio.css`). Am iPhone steht
das Regal oben und unten eine schmale Player-Leiste; Antippen klappt die Bühne als Fenster auf. Es spielt immer nur eine
Quelle: Startet man einen Sender, endet die Plex-Musik und umgekehrt. Sperrbildschirm und Kontrollzentrum zeigen Titel und
Cover und haben die Knöpfe.

Bei Plex stehen Interpret und Album unter dem Titel als Knöpfe (`src/addons/music/ui/TrackLinks.tsx`): Ein Tipp öffnet sie im
Regal, die Musik läuft weiter. Am iPhone schließt sich dabei das Fenster, von der Startseite aus öffnet sich „Musik“. Auf
Samplern ist der Interpret nur Text, weil Plex das Album dort unter „Verschiedene“ führt.

Um Play/Pause liegt ein **Ring** (`src/addons/music/ui/PlayButton.tsx`, auch in der Musik-Karte der Startseite und in der Player-Leiste):
Bei Plex füllt er sich bis zum Ende des Titels (`src/addons/music/lib/playhead.ts`). Das Radio nennt kein Ende, dort ist er
geschlossen, solange der Sender läuft, und leer bei Pause. Während „Verbinde …“ kreist ein kurzes Stück.

## Plex

Haben Eltern den eigenen Plex-Server verbunden (Einstellungen → Funktionen → Plex, nur bei eingeschaltetem Musik), spielt
Kompass die Musik von dort selbst, Plexamp braucht es nicht. Verbinden: Adresse (läuft Plex auf demselben Rechner wie
Kompass, passt `http://127.0.0.1:32400`) und Plex-Schlüssel (X-Plex-Token, so zu finden: 1. app.plex.tv im Browser
öffnen und anmelden, 2. ein Album öffnen, 3. bei einem Lied „…“ → „Informationen abrufen“ („Get Info“), 4. unten links
„XML anzeigen“ („View XML“), 5. in der Adresszeile der neuen Seite alles hinter „X-Plex-Token=“ kopieren, bis zum nächsten
„&“). Der Schlüssel liegt verschlüsselt in `data/db.json`
und geht nie an die Geräte: Listen, Cover und die Musik selbst holt der Kompass-Rechner und reicht sie durch.

Im Regal: Alben (anfangs „Neueste“ = zuletzt zu Plex hinzugefügt zuerst, umschaltbar auf „A–Z“) und Interpreten (nach
Titel), je höchstens 200 (der Rest über die Suche), und eine Suche ab zwei Buchstaben; Wiedergabelisten zeigt Kompass bewusst nicht. Ein Tipp auf ein
Album zeigt die Titel, ein Tipp auf einen Titel spielt ab dort weiter; „Alle abspielen“ oder „Zufällig“. Interpreten
zeigen ihre Alben. Spielbar sind MP3, FLAC, AAC/ALAC, WAV und AIFF; andere Formate (z. B. OGG) stehen ausgegraut da.

Cover und Interpretenbilder lässt der Kompass-Rechner einmal von Plex verkleinern und legt sie in `data/plex-covers/` ab
(höchstens 1500, die ältesten fliegen zuerst; Trennen oder Verbinden mit einem anderen Server leert den Ordner). Die Geräte dürfen jedes Bild ein
Jahr behalten, ohne nachzufragen – ein geändertes Cover hat bei Plex eine neue Adresse und kommt deshalb trotzdem an.

Damit „Musik“ schnell öffnet, wärmt der Kompass-Rechner Plex vor (`server/addons/music/plex/warm.ts`): kurz nach dem Start, nach dem
Verbinden und dann alle 10 Minuten holt er die Listen „Alben (Neueste)“ und „Interpreten“ und die ersten 48 Cover je Liste;
die Listen hält er 10 Minuten bereit. Im Regal steht Radio sofort, die Plex-Listen lädt die App still im Hintergrund vor.
Braucht eine Plex-Anfrage länger als 1,5 s, steht sie im Protokoll (`grep plex /var/log/kompass/server.log`) – so lässt
sich messen, wo die Zeit bleibt.

## AirPlay

Läuft das Radio in Safari (iPad, iPhone, Mac), zeigt die Musik-Karte oben **AirPlay**: Antippen öffnet die Apple-Auswahl
der Boxen im WLAN (auch Sonos mit AirPlay 2). Der Kompass-Rechner ist dafür nicht nötig. Andere Browser kennen diese
Auswahl nicht, dort fehlt der Knopf.

Bis wirklich Ton kommt, steht unter dem Sender „Verbinde …“ bzw. nach dem Wechsel auf Boxen „Verbinde mit Boxen …“
(Sonos braucht per AirPlay oft viele Sekunden, beim ersten Mal länger). Kommt nach 20 Sekunden nichts, startet ein Sender
einmal neu; bleibt es still, zeigt die Karte „Gerade nicht erreichbar“ (`connecting`, `STALL_MS` in `src/addons/music/lib/radio.ts`).

## Lautstärke

Am iPad und iPhone lässt sich die Lautstärke nur mit den Tasten am Gerät ändern (Apple erlaubt es Webseiten nicht).
Am Mac gibt es einen Regler.

## Senderlogos

Der Kompass-Rechner holt das Logo einmal von der Startseite des Senders und legt es in `data/home-logos/2/` ab (alle 30 Tage neu). Es nimmt das größte Symbol der Seite; ist das kleiner als 256 px, sieht es
im Web-App-Manifest nach einem größeren nach (sonst wirkt das große Bild links im Player unscharf).
Die Logos gehören den Sendern und stehen deshalb nicht im Repo. Klappt das nicht, steht der Name des Senders im Knopf.
