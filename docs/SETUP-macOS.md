# Einrichtung auf dem Mac

Der Mac ist der Server: Er speichert alle Daten, holt die Kalender ab und liefert die App ans iPad und an die iPhones.
Ideal ist ein Mac, der dauerhaft läuft (z. B. Mac mini). Ein MacBook geht auch, solange es nicht schläft.
Läuft Kompass stattdessen auf einem Linux-Server ([SETUP-Linux.md](SETUP-Linux.md)), dient der Mac nur noch zum Testen – ohne echte Daten: `DATA_DIR=./data-test npm run dev`.

**Projektordner:** `~/Developer/Kompass` (also `/Users/<dein Benutzername>/Developer/Kompass`).
Alle Befehle in dieser Anleitung werden dort ausgeführt; dort liegen auch die Familiendaten (`data/`) und `.env`.

## 1. Installieren

```bash
# Homebrew (falls noch nicht da): https://brew.sh
brew install node
git clone https://github.com/dazzah87/kompass.git ~/Developer/Kompass
cd ~/Developer/Kompass
npm install
npm run check                    # optional: prüft, dass alles funktioniert
npm run build
```

## 2. Dauerhaft starten (Autostart)

```bash
npm run service:install
grep Einrichtungscode ~/Library/Logs/Kompass/server.log   # Format: XXXX-XXXX-XXXX-XXXX
```

Der Dienst startet bei der Anmeldung am Mac und nach einem Absturz neu. Log: `~/Library/Logs/Kompass/server.log`.
Aktualisieren: `npm run update` (holt, baut, startet neu und geht bei Fehlern automatisch zurück – siehe unten).

### Server anhalten (damit er nicht ständig im Hintergrund läuft)

| Befehl | Wirkung |
|---|---|
| `npm run service:status` | zeigt, ob der Server läuft, antwortet und speichern kann (kann er nicht speichern: Fehlercode 1) |
| `npm run service:stop` | hält ihn an – bis zur nächsten Anmeldung am Mac (oder bis `service:start`) |
| `npm run service:start` | startet ihn wieder |
| `npm run service:remove` | ganz aus: kein Autostart mehr (wieder einrichten mit `npm run service:install`) |

Wichtig: Den Prozess einfach zu beenden (Aktivitätsanzeige, `kill`) hilft nicht – der Dienst startet nach einem „Absturz“ sofort neu.
Immer `service:stop` bzw. `service:remove` verwenden. Solange der Server aus ist, zeigen iPad und iPhones „Server nicht erreichbar“.

Zum Entwickeln läuft `npm run dev` im Vordergrund und endet mit **Ctrl + C**. Vorher `npm run service:stop`, sonst ist Port 8787 belegt.
Prüfen, was auf dem Port läuft: `lsof -i :8787`.

**Ruhezustand verhindern:** Systemeinstellungen → Energie (bzw. Batterie → Optionen) → „Automatischen Ruhezustand bei ausgeschaltetem Display verhindern“ aktivieren.
Alternativ im Terminal: `sudo pmset -c sleep 0` (nur am Netzteil).

## 3. Ersteinrichtung

1. Im Browser am Mac `http://localhost:8787` öffnen, Einrichtungscode eingeben und den **Superadmin** anlegen.
2. Einstellungen → Schalter **Erweitert** → **Verwaltung** → **Logins**:
   - für jeden Elternteil ein Login mit Rolle **Elternteil** (legt automatisch eure Person an),
   - für das iPad ein Login mit Rolle **Wand-Display**.
3. Einstellungen → **Familie** → Person hinzufügen, z. B. ein Kind ohne eigene E-Mail (ohne Login). Seine Termine tragt ihr im Dashboard ein und wählt bei „Für wen?“ diese Person aus.
4. Die Beispieldaten unter Einstellungen → **Kalender** → „Kalender für die ganze Familie“ ausschalten, sobald echte Kalender verbunden sind.

## 4. Von überall erreichbar – sicher mit Tailscale

Tailscale verbindet eure Geräte in einem privaten Netz. Nichts wird öffentlich ins Internet gestellt, und ihr bekommt HTTPS.
Das braucht die App z. B., damit der Bildschirm wach bleibt und sie offline startet.

1. Tailscale auf dem Mac (tailscale.com oder App Store), dem iPad und beiden iPhones installieren und mit **demselben Konto** anmelden.
2. Im Terminal am Mac:
   ```bash
   alias tailscale="/Applications/Tailscale.app/Contents/MacOS/Tailscale"
   tailscale serve --bg 8787
   tailscale serve status        # zeigt die Adresse, z. B. https://mac-mini.tailxxxx.ts.net
   ```
3. Diese **https-Adresse** nutzt ihr ab jetzt auf allen Geräten.

Die Login-Bremse zählt Fehlversuche pro Benutzer; ein Vertipper auf einem Gerät sperrt also nicht die anderen aus.

Bitte **keinen** Port im Router freigeben.

## 5. iPad als Wand-Display

Voraussetzung: **iPadOS 16.4 oder neuer**; iPhones ebenso ab iOS 16.4. Die App wird für Safari 16 gebaut, ältere Versionen werden nicht unterstützt.

**Im Heimnetz ohne Tailscale:** `localhost` meint am iPad das iPad selbst. Stattdessen die Adresse des Macs nehmen:

- Mac-Adresse anzeigen: `ipconfig getifaddr en0` (leer? dann `en1`) – ergibt z. B. `192.168.1.20`.
- Am iPad öffnen: `http://192.168.1.20:8787` (oder `http://<Mac-Name>.local:8787`; den Namen zeigt `scutil --get LocalHostName`).
- Der Server hört dafür auf allen Netzwerkkarten (`HOST=0.0.0.0` in `.env`, steht so in `.env.example`; ohne `.env` lauscht Kompass nur am Mac selbst). Fragt macOS beim Start „eingehende Verbindungen erlauben?“, mit **Erlauben** antworten.
- Ohne https fehlen: Offline-Start, Erinnerungen und Bildschirm wachhalten (dann Automatische Sperre **Nie**). Für alles: Tailscale (Schritt 4).
- `npm run dev` (Port 5173) ist absichtlich nur am Mac erreichbar; fürs iPad immer den Dienst auf Port 8787 nutzen.

1. Safari → Adresse öffnen → mit dem **Wand-Display**-Login anmelden (bleibt ein Jahr angemeldet).
2. Teilen → **Zum Home-Bildschirm** → App von dort starten (Vollbild ohne Browserleiste).
3. iPad: Einstellungen → Anzeige & Helligkeit → Automatische Sperre → **2 Minuten** (Kompass hält den Bildschirm tagsüber selbst wach und lässt ihn nachts im Ruhemodus ausgehen – spart Akku; braucht die https-Adresse, sonst **Nie**); Netzteil anschließen.
4. Optional **Geführter Zugriff** (Einstellungen → Bedienungshilfen), dann die Seitentaste 3× drücken: Das iPad bleibt in der App. Dort unter **Automatische Sperre** → **Nie** wählen: Im Geführten Zugriff gilt diese eigene Sperrzeit statt der aus Schritt 3, und iPadOS schaltet den Bildschirm sonst trotz Kompass aus. Nachts dimmt der Ruhemodus dann nur.

## 6. iPhones

Safari → Adresse → mit dem eigenen Login anmelden → Teilen → **Zum Home-Bildschirm**.
Beim ersten Login führt ein **Assistent** durch Symbol, Lieblingsfarbe und Kalender-Konten.

**Erinnerungen** (Mitteilung kurz vor Terminen): Kompass **vom Home-Bildschirm** öffnen → Einstellungen → Konto → Erinnerungen → Schalter **Auf diesem Gerät** an → „Erlauben“ tippen → **Test senden**. Klappt nur über die https-Adresse (Tailscale, Schritt 4). Vorlauf (z. B. 15 Min.) und „Meine/Alle“ gelten für alle Geräte dieses Logins. Der Mac muss wach sein – er verschickt die Erinnerungen.

## 7. Kalender verbinden (bis zu 5 pro Person)

Einstellungen → **Kalender** → bei der Person **Kalender verbinden**.

**Empfohlen – lesen und schreiben:** Google, Outlook/Hotmail und iCloud direkt verbinden. Termine aus Kompass landen
dann im echten Kalender, Änderungen vom Handy sind nach spätestens 1 Minute sichtbar. Einrichtung: [SYNC.md](SYNC.md).

**Alternative – nur lesen** („Nur lesen per Link“). Die Links holst du am besten **am Mac im Browser**:

- **Gmail**: calendar.google.com → ⚙️ Einstellungen → links den Kalender wählen → „Kalender integrieren“ → **Geheime Adresse im iCal-Format** kopieren.
- **Hotmail/Outlook.com**: outlook.live.com → ⚙️ Einstellungen → Kalender → Geteilte Kalender → **Kalender veröffentlichen** → „Alle Details anzeigen“ → Veröffentlichen → **ICS-Link** kopieren.

Mit „Testen“ siehst du sofort, ob der Link funktioniert. Termine über Links sind im Dashboard **nur lesbar** und werden alle 5 Minuten abgeglichen.
Wie schnell Google bzw. Microsoft Änderungen in diesen Link übernehmen, bestimmen die Anbieter.

## Aktualisieren

```bash
cd ~/Developer/Kompass
npm run update
```

Das holt die neueste Version, installiert, baut, startet den Dienst neu und **prüft, dass wirklich die neue Version antwortet** (nicht noch der alte Server). Am Ende steht „✔ Kompass … läuft“. Familiendaten (`data/`) und `.env` bleiben unberührt.
Bricht es ab, steht der Grund dabei. Die häufigsten:

- **„keine Git-Kopie“** – der Ordner wurde einmal als ZIP geladen. Einmalig umstellen (Daten bleiben erhalten):
  ```bash
  cd ~/Developer/Kompass && cp -R data ~/Desktop/kompass-daten-sicherung
  git init -b main && git remote add origin https://github.com/dazzah87/kompass.git
  git fetch origin && git reset --hard origin/main && git branch -u origin/main
  npm run update
  ```
- **„Dateien geändert“** – im Ordner wurde etwas von Hand verändert (`package-lock.json` zählt nicht: die schreibt npm selbst um, das Update setzt sie automatisch zurück). `git status` zeigt was; verwerfen mit `git checkout -- <datei>` oder beiseitelegen mit `git stash`.
- **„Holen fehlgeschlagen“** – Internet prüfen und ob github.com erreichbar ist (das Repository ist öffentlich, eine Anmeldung braucht es nicht).
- **„antwortet nicht“** – die letzten Protokollzeilen stehen darunter; vollständig: `tail -50 ~/Library/Logs/Kompass/server.log`.
- **„↩ zurück zu …“** – die neue Version ließ sich nicht installieren, bauen oder starten. Das Update geht dann **automatisch zur vorherigen Version zurück** und startet sie wieder; Kompass läuft weiter wie vorher. Hatte die neue Version den Datenstand schon umgestellt, legt es dafür die Kopie von vor dem Update zurück (der kurze Stand danach bleibt als Sicherung in `data/backups/`). Die Zeilen darüber zeigen den Grund – bitte weitergeben. Das nächste `npm run update` versucht es erneut.
- **„kann aber db.json nicht speichern“** – Kompass läuft, aber Änderungen landen nicht auf der Platte (meist: Platte voll). Platz schaffen (`df -h .` zeigt, wie viel frei ist); Kompass versucht es alle 30 Sekunden erneut und schreibt „Speichern von db.json klappt wieder.“ ins Protokoll. Bis dahin nicht neu starten – sonst gehen die Änderungen seit dem letzten Speichern verloren.
- **Protokoll**: wird beim Neustart des Dienstes (also bei jedem Update) auf 5 MB begrenzt; Älteres steht in `server.log.1`.

Offene Geräte (Wand-iPad, iPhones, Browser am Mac) holen sich die neue Version danach selbst: beim Öffnen oder Neuladen sofort, sonst in der nächsten Ruhepause (2 Minuten ohne Tippen). Grafiken und Seite fragt der Browser bei jedem Laden neu an. Nur das Symbol auf dem Home-Bildschirm übernimmt iOS erst, wenn man Kompass dort entfernt und neu hinzufügt.

## Sicherung

Alle Daten liegen in `data/` im Projektordner. Time Machine sichert sie automatisch mit.
Kompass legt außerdem **jeden Tag selbst eine Sicherung** an: `data/backups/db-JJJJ-MM-TT.json`, die letzten 14 Tage bleiben erhalten. Vor jedem Update, das den Datenstand anhebt, entsteht zusätzlich `data/backups/vor-update-….json`; solche einmaligen Kopien räumt Kompass nach 60 Tagen auf (die neuesten 3 bleiben immer).
Ist die Datei einmal beschädigt, lädt Kompass beim Start automatisch die neueste lesbare Sicherung.
### Zweiter Ort (empfohlen): falls die Festplatte des Macs ausfällt

Kompass legt dann zusätzlich jeden Tag eine **verschlüsselte** Kopie (Daten und Personenfotos) an einem zweiten Ort ab (stündlich aufgefrischt, letzte 30 Tage), z. B. in iCloud Drive oder auf einem USB-Stick. In `.env`:

```bash
BACKUP_DIR="/Users/<name>/Library/Mobile Documents/com~apple~CloudDocs/Kompass-Sicherung"   # Ordner vorher anlegen
BACKUP_PASSWORD="mindestens-12-zeichen-gut-aufheben"
```

Danach `npm run update`. Unter Einstellungen → **Erweitert** → **Verwaltung** → **Sicherung am zweiten Ort** steht, wann zuletzt gesichert wurde. Klappt es nicht (Ordner fehlt, Stick abgezogen) oder kam 2 Tage nichts Neues, erscheint ein Hinweis am Zahnrad.
**Das Passwort gut aufheben** (z. B. im Passwort-Manager) – ohne lässt sich die Sicherung nicht öffnen.

### Zurückspielen

```bash
npm run service:stop
npm run restore -- "<Pfad zur Sicherung>"   # data/backups/db-….json oder kompass-….json.enc vom zweiten Ort
npm run service:start
```

Läuft Kompass noch auf diesen Daten, bricht das Werkzeug ab (sonst überschriebe der Dienst den zurückgespielten Stand beim nächsten Speichern); dasselbe gilt für `npm run reset-password`. Das Werkzeug prüft vorher, ob die Datei lesbar ist (verschlüsselte mit `BACKUP_PASSWORD` aus `.env`; fehlt es dort, fragt es verdeckt danach), und legt den bisherigen Stand als `data/backups/vor-wiederherstellung-….json` beiseite. Fotos und der Schlüssel zu den Kalender-Zugangsdaten (`data/secret.key`) aus der Sicherung am zweiten Ort kommen mit zurück; der bisherige Schlüssel wird als `data/secret.key.vor-wiederherstellung-…` beiseitegelegt. Den Schlüssel der Sicherung prüft schon der Probelauf; Kalender-Zugänge, die er nicht öffnet, nennt das Werkzeug (diese Konten danach neu verbinden).
**Umzug von Hand** (ganzen `data/`-Ordner kopieren): `data/secret.key` gehört dazu – sonst müssen alle verbundenen Kalender neu verbunden werden. Beim Zurückspielen einer Tageskopie aus `data/backups/` gilt der Schlüssel, der gerade in `data/` liegt.

**Einmal im Jahr üben:** echt zurückspielen, aber in einen eigenen Ordner – Schritt für Schritt in `docs/SETUP-Linux.md` („Zurückspielen üben“). Kürzer, nur der Probelauf: prüft, ob sich die Sicherung öffnen und zurückspielen ließe, und verändert nichts. Kompass darf dabei weiterlaufen.

```bash
cd ~/Developer/Kompass && npm run restore -- --probe "<Pfad zur neuesten kompass-….json.enc>"
```

Kommt „✔ Probelauf geklappt“ mit der richtigen Zahl an Personen und Fotos, ist die Sicherung in Ordnung. Auf einem neuen Mac: erst Kompass installieren (Schritt 1), `.env` mit demselben Passwort anlegen, dann zurückspielen.
Zusätzlich: Einstellungen → **Erweitert** → **Verwaltung** → **Daten & Sicherung** → Export → **Herunterladen** (zum Ansehen, keine Sicherung zum Zurückspielen).
