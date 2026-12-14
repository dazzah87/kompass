# Bereich „HomeKit“: Radio, AirPlay und Plexamp

„HomeKit“ ist anfangs aus. Einschalten: Einstellungen → Funktionen → **HomeKit**. Das Radio (rbb24 Inforadio,
radioeins, JAM FM, 94,3 rs2) spielt sofort auf dem Gerät, auf dem man es antippt – dafür braucht es keine Verbindung
und keine Zugangsdaten.

## Läuft gerade

Schickt der Sender Interpret und Titel im Stream mit (ICY-Angaben), steht beides unter dem Sendernamen. Der Browser kommt an
diese Angaben nicht heran, deshalb fragt der Kompass-Rechner: Er öffnet den Stream kurz, liest bis zur ersten Angabe und
schließt ihn wieder (höchstens alle 20 s je Sender, nur solange irgendwo dieser Sender läuft). Sagt der Sender nichts
(Wortbeiträge, Nachrichten) oder nur seinen Namen, bleibt die Zeile leer.

## Plexamp

Unter dem Radio steht die Karte **Plexamp**, sobald Eltern den eigenen Plex-Server verbunden haben (Einstellungen → Funktionen
→ Plexamp, nur bei eingeschaltetem HomeKit): Adresse (läuft Plex auf demselben Rechner wie Kompass, passt `http://127.0.0.1:32400`)
und Plex-Schlüssel (X-Plex-Token: in Plex Web bei einem Album „…“ → „Informationen abrufen“ → „XML anzeigen“, dann steht er in
der Adresse). Der Schlüssel liegt verschlüsselt in `data/db.json` und geht nie an die Geräte.

Die Karte zeigt, was auf dem Plex-Server gerade an Musik läuft: Cover, Titel, Interpret, Album und auf welchem Gerät, bei
mehreren Geräten untereinander (spielende zuerst, höchstens drei). Gefragt wird alle 10 Sekunden, solange der Bereich offen ist;
der Kompass-Rechner fragt Plex dabei höchstens alle 5 Sekunden. Zu sehen ist alles, was über diesen Plex-Server läuft, also auch
Musik von Freigaben an Freunde.

Gespielt wird in **Plexamp** selbst: „Plexamp öffnen“ (nur auf iPhone, iPad und Mac, nicht am Wand-iPad) öffnet die App, dort wählt man Musik und
über AirPlay die Boxen. Fernsteuern (Pause, Weiter) kann Kompass Plexamp nicht, dafür gibt es keine offizielle Schnittstelle,
und ein bestimmtes Album lässt sich über den Link nicht anspringen.

## AirPlay

Läuft das Radio in Safari (iPad, iPhone, Mac), zeigt die Musik-Karte oben **AirPlay**: Antippen öffnet die Apple-Auswahl
der Boxen im WLAN (auch Sonos mit AirPlay 2). Der Kompass-Rechner ist dafür nicht nötig. Andere Browser kennen diese
Auswahl nicht, dort fehlt der Knopf.

## Lautstärke

Am iPad und iPhone lässt sich die Lautstärke nur mit den Tasten am Gerät ändern (Apple erlaubt es Webseiten nicht).
Am Mac gibt es einen Regler.

## Senderlogos

Der Kompass-Rechner holt das Logo einmal von der Startseite des Senders und legt es in `data/home-logos/` ab (alle 30 Tage neu).
Die Logos gehören den Sendern und stehen deshalb nicht im Repo. Klappt das nicht, steht der Name des Senders im Knopf.
