# Kompass auf einem Linux-Server (Debian, z. B. Seedbox oder VPS)

Für einen Server, der rund um die Uhr läuft: Der Mac muss dann nicht mehr wach bleiben, auch nicht für Erinnerungen.
Getestet für **Debian 12 (Bookworm)** mit root-Zugang und systemd. Alle Befehle als **root**.
Grundsatz wie am Mac: Kompass ist **nur über Tailscale** erreichbar, nie offen im Internet (`SECURITY.md`).

**Läuft schon etwas anderes auf dem Server** (z. B. swizzin mit nginx, Radarr, Sonarr)? Das stört nicht: Kompass lauscht nur auf `127.0.0.1:8787` und hat einen eigenen Nutzer.
Vorher prüfen, dass Port 8787 frei ist: `ss -ltn | grep 8787` (keine Ausgabe = frei). Sonst `PORT=` in `.env` ändern.

## 1. Node.js 26 LTS

Debian 12 bringt nur Node 18 mit – zu alt (nötig: 22.18 oder neuer).

```bash
apt-get update && apt-get install -y curl git ca-certificates
curl -fsSL https://deb.nodesource.com/setup_26.x | bash -
apt-get install -y nodejs
node -v                                        # v26.…
```

## 2. Kompass holen

Das Repository ist privat. Am sichersten mit einem **Deploy-Key** (nur lesen, nur dieses Repository):

```bash
ssh-keygen -t ed25519 -N "" -C kompass-server -f /root/.ssh/kompass_deploy
cat /root/.ssh/kompass_deploy.pub              # auf GitHub eintragen: Repository → Settings → Deploy keys → Add (ohne „write access“)
cat >> /root/.ssh/config <<'EOF'
Host github-kompass
  HostName github.com
  User git
  IdentityFile /root/.ssh/kompass_deploy
  IdentitiesOnly yes
EOF
git clone github-kompass:dazzah87/kompass.git /opt/kompass
cd /opt/kompass
npm ci --ignore-scripts && npm run build
```

Der Ordner gehört root; der Dienst darf ihn nur lesen und schreibt nur in `data/`. `--ignore-scripts`: Installationsskripte der Pakete laufen so nicht als root (Kompass braucht keine); `npm run update` macht das als root genauso.
Bitte nicht unter `/root` oder einem Home-Ordner ablegen – dort kann der Dienst-Nutzer nicht lesen.

## 3. Einstellungen (`.env`)

```bash
cp .env.example .env
```

Wichtig auf dem Server: `TZ=Europe/Berlin` (steht schon drin). `HOST` wird ignoriert – der Dienst lauscht immer nur lokal.
Kalender-Sync mit Google/Microsoft: `PUBLIC_URL` auf die Tailscale-Adresse aus Schritt 5 setzen und die Rückleitungs-Adressen dort anpassen (`docs/SYNC.md`).

## 4. Als Dienst starten

```bash
npm run service:install
grep Einrichtungscode /var/log/kompass/server.log   # nur bei ganz neuer Einrichtung (ohne mitgebrachte Daten)
```

Das legt den Nutzer `kompass` und den systemd-Dienst `kompass` an: Start beim Hochfahren, Neustart nach Absturz, gehärtet (kein Schreiben außer `data/` und `BACKUP_DIR`).
Startet er gar nicht (zehn Versuche in gut zwei Minuten), gibt systemd auf, statt endlos weiterzuversuchen. Grund im Log nachsehen, beheben, dann `npm run service:start`.
Log: `/var/log/kompass/server.log` (wird bei jedem Neustart auf 5 MB begrenzt, im Dauerbetrieb wöchentlich bzw. ab 10 MB per logrotate, 4 ältere Stände).

| Befehl | Zweck |
|---|---|
| `npm run service:status` | zeigt, ob der Server läuft, antwortet und speichern kann (kann er nicht speichern: Fehlercode 1) |
| `npm run service:stop` | hält ihn an – bis zum nächsten Hochfahren (oder bis `service:start`) |
| `npm run service:start` | startet ihn wieder |
| `npm run service:remove` | ganz aus: kein Autostart mehr |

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
3. Auf dem Server: `cd /opt/kompass && npm run service:install` (übernimmt die Daten für den Dienst-Nutzer).
4. Auf dem Wand-iPad und den iPhones die **neue https-Adresse** öffnen, anmelden und neu zum Home-Bildschirm hinzufügen. Erinnerungen dort neu einschalten (Einstellungen → Konto).
5. Der Mac kann danach zum Testen dienen, ohne echte Daten: `DATA_DIR=./data-test npm run dev`.

## Aktualisieren

```bash
cd /opt/kompass && npm run update
```

Gleicher Ablauf wie am Mac: holen, bauen, neu starten, prüfen – und automatisch zurück, wenn die neue Version nicht läuft.
Die Pakete der laufenden Version liegen dabei in `.update/` bereit: Scheitert das Installieren (z. B. kein Internet), kommen sie zurück, und Kompass startet auch nach dem nächsten Neustart. Zwei Updates gleichzeitig gehen nicht; das zweite bricht mit „Es läuft schon ein Update“ ab. Muss der Rückweg den Datenstand von vor dem Update zurücklegen, läuft das mit den Rechten des Dienstnutzers (dem `data/` gehört), nicht als root.

**Tipp – kurzer Befehl:** ein kleines Skript `/usr/local/bin/kompass-update` mit `sudo bash -c 'cd /opt/kompass && npm run update'` erlaubt das Update auch als normaler Nutzer mit einem Wort: `kompass-update`.

## Sicherung

Kompass sichert wie am Mac täglich nach `data/backups/`. Für einen **zweiten Ort** (falls der Server ausfällt) in `.env`:

```bash
BACKUP_DIR=/srv/kompass-sicherung              # vorher: mkdir -p /srv/kompass-sicherung
BACKUP_PASSWORD="mindestens-12-zeichen-gut-aufheben"
```

Danach `npm run service:install`. Der Ordner liegt noch auf demselben Server – also von dort regelmäßig wegholen, z. B. am Mac (Terminal, einmal `crontab -e`):

```bash
0 9 * * * rsync -a sicherung@seedbox:/srv/kompass-sicherung/ "$HOME/Library/Mobile Documents/com~apple~CloudDocs/Kompass-Sicherung/"
```

`sicherung` ist ein eigener Nutzer auf dem Server, der den Ordner nur lesen darf – nicht `root`: ein gestohlener Mac-Schlüssel gäbe sonst vollen Zugriff auf den Server. Die Dateien sind verschlüsselt; ohne `BACKUP_PASSWORD` lassen sie sich nicht öffnen. Sie enthalten auch den Schlüssel `data/secret.key`, mit dem Kompass die Zugangsdaten verbundener Kalender in `db.json` verschlüsselt – wer `data/` von Hand umzieht, nimmt ihn mit. Zurückspielen: wie in `docs/SETUP-macOS.md` (Abschnitt „Zurückspielen“), Befehle als root in `/opt/kompass`.
