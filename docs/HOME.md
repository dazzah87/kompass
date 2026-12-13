# Bereich „HomeKit“: Radio, AirPlay und „Heute“

„HomeKit“ ist anfangs aus. Einschalten: Einstellungen → Funktionen → **HomeKit**. Das Radio (rbb24 Inforadio,
radioeins, JAM FM, 94,3 rs2) spielt sofort auf dem Gerät, auf dem man es antippt – dafür braucht es keine Verbindung
und keine Zugangsdaten.

## Läuft gerade

Schickt der Sender Interpret und Titel im Stream mit (ICY-Angaben), steht beides unter dem Sendernamen. Der Browser kommt an
diese Angaben nicht heran, deshalb fragt der Kompass-Rechner: Er öffnet den Stream kurz, liest bis zur ersten Angabe und
schließt ihn wieder (höchstens alle 20 s je Sender, nur solange irgendwo dieser Sender läuft). Sagt der Sender nichts
(Wortbeiträge, Nachrichten) oder nur seinen Namen, bleibt die Zeile leer.

## Heute

Neben der Musik (am iPhone darunter) steht, was heute ansteht: Wetter (wenn eingeschaltet), Ganztägiges wie Feiertage und
Geburtstage, was gerade läuft und die nächsten Termine, dazu offene Aufgaben (wenn Aufgaben eingeschaltet sind). Nur zum
Ansehen; Termine bearbeitet man im Kalender.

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
