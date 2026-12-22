# Kompass auf einem Linux-Server (Debian, z. B. Seedbox oder VPS)

Für einen Server, der rund um die Uhr läuft: Der Mac muss dann nicht mehr wach bleiben, auch nicht für Erinnerungen.
Getestet für **Debian 12 (Bookworm)** mit root-Zugang und systemd. Alle Befehle als **root**.
Grundsatz wie am Mac: Kompass ist **nur über Tailscale** erreichbar, nie offen im Internet (`SECURITY.md`).

**Läuft schon etwas anderes auf dem Server** (z. B. swizzin mit nginx, Radarr, Sonarr)? Das stört nicht: Kompass lauscht nur auf `127.0.0.1:8787` und hat einen eigenen Nutzer.
Vorher prüfen, dass Port 8787 frei ist: `ss -ltn | grep 8787` (keine Ausgabe = frei). Sonst `PORT=` in `.env` ändern.

## 1. Node.js 26 LTS

Debian 12 bringt nur Node 18 mit – zu alt (nötig: 22.18 oder neuer).

```bash
apt-get update && apt-get install -y curl git ca-certificates python3-venv
curl -fsSL https://deb.nodesource.com/setup_26.x | bash -
apt-get install -y nodejs
node -v                                        # v26.…
```

## 2. Kompass holen

Das Repository ist öffentlich, Holen braucht keine Anmeldung:

```bash
git clone https://github.com/dazzah87/kompass.git /opt/kompass
cd /opt/kompass
bash scripts/build.sh
```

Der Ordner gehört root; der Dienst darf ihn nur lesen und schreibt nur in `data/`. Installieren und Bauen (`scripts/build.sh`) laufen als eigener Nutzer `kompass-bau` ohne Rechte, der nur `node_modules/` und `dist/` beschreiben darf, und ohne Installationsskripte der Pakete: Bau-Werkzeuge aus npm laufen so nie als root. `bash scripts/update.sh` macht das genauso; nur der Neustart des Dienstes läuft als root.
Bitte nicht unter `/root` oder einem Home-Ordner ablegen – dort kann der Dienst-Nutzer nicht lesen.
Ältere Installationen holen noch über einen Deploy-Key (`git remote -v` zeigt `github-kompass:`); das funktioniert weiter. Umstellen ist möglich, aber nicht nötig: `git -C /opt/kompass remote set-url origin https://github.com/dazzah87/kompass.git`.

## 3. Einstellungen (`.env`)

```bash
cp .env.example .env
```

Wichtig auf dem Server: `TZ=Europe/Berlin` (steht schon drin). `HOST` wird ignoriert – der Dienst lauscht immer nur lokal.
Kalender-Sync mit Google/Microsoft: `PUBLIC_URL` auf die Tailscale-Adresse aus Schritt 5 setzen und die Rückleitungs-Adressen dort anpassen (`docs/SYNC.md`).

## 4. Als Dienst starten

```bash
bash scripts/service.sh
grep Einrichtungscode /var/log/kompass/server.log   # nur bei ganz neuer Einrichtung (ohne mitgebrachte Daten)
```

Das legt den Nutzer `kompass` und den systemd-Dienst `kompass` an: Start beim Hochfahren, Neustart nach Absturz, gehärtet (kein Schreiben außer `data/` und `BACKUP_DIR`).
Startet er gar nicht (zehn Versuche in gut zwei Minuten), gibt systemd auf, statt endlos weiterzuversuchen. Grund im Log nachsehen, beheben, dann `bash scripts/service.sh start`.
Log: `/var/log/kompass/server.log` (wird bei jedem Neustart auf 5 MB begrenzt, im Dauerbetrieb wöchentlich bzw. ab 10 MB per logrotate, 4 ältere Stände).

| Befehl | Zweck |
|---|---|
| `bash scripts/service.sh status` | zeigt, ob der Server läuft, antwortet und speichern kann (kann er nicht speichern: Fehlercode 1) |
| `bash scripts/service.sh stop` | hält ihn an – bis zum nächsten Hochfahren (oder bis `service.sh start`) |
| `bash scripts/service.sh start` | startet ihn wieder |
| `bash scripts/service.sh remove` | ganz aus: kein Autostart mehr |

## 5. Tailscale (https-Adresse für iPad und iPhones)

```bash
curl -fsSL https://tailscale.com/install.sh | sh
tailscale up                                   # Link öffnen, mit demselben Konto wie iPad und iPhones anmelden
tailscale serve --bg 8787
tailscale serve status                         # zeigt die Adresse, z. B. https://seedbox.tailxxxx.ts.net
```

**Server in einem Container** (`systemd-detect-virt` zeigt `lxc` oder `openvz`)? Fehlt dort `/dev/net/tun`, startet Tailscale nicht normal.
Dann in `/etc/default/tailscaled` die Zeile `FLAGS="--tun=userspace-networking"` setzen und `systemctl restart tailscaled`. `tailscale serve` funktioniert so genauso.

Keine Ports freigeben, kein `tailscale funnel`.

## 6. Umzug vom Mac

1. Am Mac: `cd ~/Developer/Kompass && npm run service:remove` (ab jetzt keine Änderungen mehr am Mac; die Daten bleiben, zurück jederzeit mit `npm run service:install`). **`service:stop` reicht nicht:** Der Dienst startet sonst bei der nächsten Anmeldung am Mac wieder und gleicht dann mit altem Stand Kalender ab und verschickt Erinnerungen – doppelt zum Server.
2. `data/` (und `.env`, falls vorhanden) auf den Server kopieren, z. B. über Tailscale:
   ```bash
   rsync -a ~/Developer/Kompass/data/ root@seedbox:/opt/kompass/data/
   ```
3. Auf dem Server: `cd /opt/kompass && bash scripts/service.sh` (übernimmt die Daten für den Dienst-Nutzer).
4. Auf dem Wand-iPad und den iPhones die **neue https-Adresse** öffnen, anmelden und neu zum Home-Bildschirm hinzufügen. Erinnerungen dort neu einschalten (Einstellungen → Konto).
5. Der Mac kann danach zum Testen dienen, ohne echte Daten: `DATA_DIR=./data-test npm run dev`.

## Aktualisieren

```bash
cd /opt/kompass && bash scripts/update.sh
```

Gleicher Ablauf wie am Mac: holen, bauen, neu starten, prüfen – und automatisch zurück, wenn die neue Version nicht läuft.
Die Pakete der laufenden Version liegen dabei in `.update/` bereit: Scheitert das Installieren (z. B. kein Internet), kommen sie zurück, und Kompass startet auch nach dem nächsten Neustart. Zwei Updates gleichzeitig gehen nicht; das zweite bricht mit „Es läuft schon ein Update“ ab. Muss der Rückweg den Datenstand von vor dem Update zurücklegen, läuft das mit den Rechten des Dienstnutzers (dem `data/` gehört), nicht als root.

Zum Schluss richtet das Update einmalig die Vorlesestimme **Eva** ein (`scripts/piper.sh`: Piper aus dem weitergeführten Projekt OHF-Voice/piper1-gpl als Python-Paket von PyPI und die Stimme von Hugging Face, alles mit festem Prüfwert, nach `.piper/`; braucht `python3-venv`). Klappt das nicht, läuft Kompass trotzdem und liest mit der Gerätestimme; das nächste Update versucht es erneut. Ebenso richtet es das **Mithören** für „Kurz gemeldet“ ein (`scripts/whisper.sh`: Spracherkennung faster-whisper von PyPI, das Modell „small“ und fürs Zuordnen nach dem Sinn das kleine Modell multilingual-e5-small von Hugging Face, mit festem Prüfwert, nach `.whisper/`, etwa 0,6 GB Platz und beim Mithören rund 1 GB Arbeitsspeicher und vier Prozessorkerne mit niedriger Priorität).

Gibt es nichts Neues und läuft Kompass mit genau diesem Stand, endet das Update gleich mit „nichts zu tun“ (kein Installieren, Bauen, Neustart). Sind die Pakete gleich geblieben (`package.json`, `package-lock.json`), wird nur die Oberfläche neu gebaut, ohne `npm ci`. Alles trotzdem neu (z. B. zum Reparieren): `bash scripts/update.sh --neu`.

**Nächtlich von selbst:** `AUTO_UPDATE=1` in `.env`, dann `bash scripts/service.sh`. Das richtet den systemd-Zeitplan `kompass-update.timer` ein: jede Nacht um 4 Uhr (Zeitzone aus `TZ`) dasselbe Update mit Rücknahme; war der Server um 4 Uhr aus, gleich nach dem Hochfahren (`scripts/install-linux-autoupdate.sh`, `scripts/auto-update.sh`). Protokoll der letzten Runde: `.update/auto-update.log` (auch `journalctl -u kompass-update`). Scheitert ein Update, wird es zurückgenommen oder lief drei Tage keine Runde, zeigt das Zahnrad dem Admin einen Hinweis; ein gelungenes Update von Hand räumt ihn ab. Wieder aus: `AUTO_UPDATE=0`, dann `bash scripts/service.sh`. Wann lief es zuletzt, wann als Nächstes: `systemctl list-timers kompass-update.timer`.

**Als root nie über `npm run …`:** npm sucht Programme (`bash`, `git` …) zuerst in `node_modules/.bin`, und den Ordner füllen die Pakete – ein manipuliertes Paket bekäme so alle Rechte. Darum stehen hier überall die direkten Befehle.

**Tipp – kurzer Befehl:** ein kleines Skript `/usr/local/bin/kompass-update` mit `sudo bash -c 'cd /opt/kompass && bash scripts/update.sh "$@"' kompass-update "$@"` erlaubt das Update auch als normaler Nutzer mit einem Wort: `kompass-update` (oder `kompass-update --neu`).

## Sicherung

Kompass sichert wie am Mac täglich nach `data/backups/`. Für einen **zweiten Ort** (falls der Server ausfällt) in `.env`:

```bash
BACKUP_DIR=/srv/kompass-sicherung              # vorher: mkdir -p /srv/kompass-sicherung
BACKUP_PASSWORD="mindestens-12-zeichen-gut-aufheben"
```

Danach `bash scripts/service.sh`. Das gibt den Ordner dem Dienst (schreiben) und der Gruppe `kompass-sicherung` (nur lesen); neue Sicherungsdateien sind für diese Gruppe lesbar.
Der Ordner liegt noch auf demselben Server – also von dort regelmäßig wegholen. Dafür einmal einen eigenen Nutzer `sicherung` anlegen, der nur diesen Ordner lesen darf:

```bash
useradd --create-home --shell /bin/sh --groups kompass-sicherung sicherung
command -v rrsync                              # muss einen Pfad zeigen (gehört zu rsync)
install -d -m 700 -o sicherung -g sicherung /home/sicherung/.ssh
# den öffentlichen Schlüssel des Mac (Inhalt von ~/.ssh/id_ed25519.pub) hinter „restrict “ einsetzen:
echo 'command="rrsync -ro /srv/kompass-sicherung",restrict ssh-ed25519 AAAA… mac' > /home/sicherung/.ssh/authorized_keys
chown sicherung: /home/sicherung/.ssh/authorized_keys && chmod 600 /home/sicherung/.ssh/authorized_keys
```

Am Mac (Terminal, einmal `crontab -e`), täglich um 9 Uhr in die iCloud:

```bash
0 9 * * * rsync -a sicherung@seedbox: "$HOME/Library/Mobile Documents/com~apple~CloudDocs/Kompass-Sicherung/"
```

`rrsync -ro` erlaubt dem Schlüssel nur das Lesen genau dieses Ordners – kein Anmelden, kein Schreiben. Bewusst nicht `root`: ein gestohlener Mac-Schlüssel gäbe sonst vollen Zugriff auf den Server. Die Dateien sind verschlüsselt; ohne `BACKUP_PASSWORD` lassen sie sich nicht öffnen. Sie enthalten auch den Schlüssel `data/secret.key`, mit dem Kompass die Zugangsdaten verbundener Kalender und die Kalender-Links in `db.json` verschlüsselt – wer `data/` von Hand umzieht, nimmt ihn mit. 

### Zurückspielen

Als root in `/opt/kompass`:

```bash
bash scripts/service.sh stop
runuser -u kompass -- node server/restore-cli.ts "<Pfad zur Sicherung>"   # data/backups/db-….json oder kompass-….json.enc
bash scripts/service.sh start
```

`runuser -u kompass --` ist wichtig: Das Werkzeug schreibt so mit den Rechten des Dienstes, dem `data/` gehört, nicht mit allen Rechten. Die Sicherung muss der Nutzer `kompass` lesen können – eine vom Mac geholte Datei also z. B. nach `/tmp` legen, nicht nach `/root`. Was dabei beiseitegelegt wird und wie der Probelauf geht: `docs/SETUP-macOS.md`, Abschnitt „Zurückspielen“.
**Passwort vergessen?** Ebenso bei angehaltenem Dienst: `runuser -u kompass -- node server/cli.ts <benutzername>`.

## Notfall – kurz

Alle Befehle als root im Ordner `/opt/kompass`.

| Was passiert | Was tun |
| --- | --- |
| Kompass antwortet nicht | `bash scripts/service.sh status` zeigt, ob der Dienst läuft. Hat systemd nach zehn Fehlstarts aufgegeben: Ursache im Protokoll (`tail -50 /var/log/kompass/server.log`), dann `bash scripts/service.sh start`. |
| „Kann db.json nicht speichern“ | Meist ist die Platte voll (`df -h /opt/kompass`). Platz schaffen (Seedbox: alte Downloads), dann speichert Kompass von selbst wieder – Änderungen bleiben bis dahin im Speicher, also den Dienst nicht neu starten. |
| Update brach mittendrin ab (Strom, SSH weg) | `bash scripts/update.sh` erneut: Pakete aus `.update/` werden zurückgelegt, eine verwaiste Sperre wird erkannt. |
| Update meldet „Kompass ist jetzt AUS“ | Die angezeigten Befehle ausführen (Datenstand zurücklegen, `bash scripts/service.sh start`). |
| Sicherung am zweiten Ort fehlt | Ordner (`BACKUP_DIR`) prüfen bzw. einhängen; Kompass läuft ohne ihn weiter und zeigt den Hinweis in den Einstellungen. |
| Uhrzeiten stimmen nicht | `timedatectl` – Zeitabgleich muss an sein (`NTP service: active`). |
| Daten kaputt oder versehentlich gelöscht | Probelauf `runuser -u kompass -- node server/restore-cli.ts --probe <Datei>`, dann wie unter „Zurückspielen“ (Dateien in `data/backups/` oder vom zweiten Ort, mit `BACKUP_PASSWORD`). |

Wo liegt `BACKUP_PASSWORD`? Nicht nur in `.env` auf dem Server – zusätzlich in einem Passwort-Manager, sonst ist die Sicherung am zweiten Ort nach einem Totalausfall wertlos.

## Zurückspielen üben (einmal im Jahr)

Am besten am Mac, mit der Datei, die dort angekommen ist – so ist geprüft, was im Ernstfall zählt: Die Datei kommt beim Abholer an, das Passwort aus dem Passwort-Manager öffnet sie, und Fotos und Schlüssel sind dabei. Kompass auf dem Server läuft dabei einfach weiter.

```bash
cd ~/Developer/Kompass && git pull && npm ci      # gleicher Stand wie der Server, sonst ist die Sicherung „zu neu“
DATA_DIR=./data-uebung node server/restore-cli.ts "$HOME/Library/Mobile Documents/com~apple~CloudDocs/Kompass-Sicherung/kompass-<neuestes Datum>.json.enc"
```

Das Werkzeug fragt nach dem Passwort (verdeckt, aus dem Passwort-Manager einfügen; steht in der `.env` des Macs schon ein `BACKUP_PASSWORD`, nimmt es das) und spielt die Sicherung echt in den Ordner `data-uebung` zurück. Kommt „✔ Zurückgespielt“ mit der richtigen Zahl an Personen, eigenen Terminen und Fotos, ist alles in Ordnung. Danach den Ordner löschen: `rm -rf data-uebung`.
Kompass **nicht** mit diesem Ordner starten: Die Kopie enthält die echten Kalender-Konten und Handys – Erinnerungen und Kalender-Abgleich liefen sonst doppelt.
Dasselbe geht auf dem Server (als root in `/opt/kompass`, z. B. `DATA_DIR=/tmp/kompass-uebung node server/restore-cli.ts /srv/kompass-sicherung/<datei>`), prüft aber nicht, ob die Datei beim Abholer ankommt.
Gesperrt ist nur der Ordner, auf dem Kompass gerade läuft: Dort bricht das Werkzeug ab, bis der Dienst gestoppt ist.
