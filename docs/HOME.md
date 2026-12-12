# Bereich „Home“: Sonos, Radio, Waschmaschine und Trockner

„Home“ ist anfangs aus. Einschalten: Einstellungen → Allgemein → Funktionen → **Home**. Das Radio (rbb24 Inforadio,
radioeins, JAM FM, 94,3 rs2) spielt sofort auf dem Gerät, auf dem man es antippt – dafür braucht es keine Verbindung.
Für Sonos und Home Connect braucht der Kompass-Rechner je einen kostenlosen **Entwicklerzugang** (einmalig, 10 Minuten).

Beide Dienste laufen über ihre offizielle Cloud. Der Kompass-Rechner muss also **nicht** im Heimnetz stehen
(die Seedbox reicht, Zugang nur über Tailscale). Tokens liegen verschlüsselt in `data/db.json` (wie die Kalender-Konten,
`server/secretBox.ts`).

## Rückkehr-Adresse

Beide Dienste schicken nach der Anmeldung zurück an
`https://<deine-tailscale-adresse>/api/home/oauth/sonos/callback` bzw. `…/api/home/oauth/homeconnect/callback`.
Damit das immer dieselbe Adresse ist, in `.env` `PUBLIC_URL=https://<deine-tailscale-adresse>` setzen (wie beim Kalender-Sync, `docs/SYNC.md`).

## Sonos

1. Auf https://integration.sonos.com ein Konto anlegen, **New Control Integration** erstellen, darin einen **API-Schlüssel**.
2. Als **Redirect URI** die Rückkehr-Adresse oben eintragen (`…/api/home/oauth/sonos/callback`).
3. „Key“ und „Secret“ in `.env` eintragen: `SONOS_CLIENT_ID=…` und `SONOS_CLIENT_SECRET=…`, dann `kompass-update` (startet neu).
4. Einstellungen → Allgemein → Home → Sonos → **Verbinden**, mit dem Sonos-Konto anmelden.

Hinweise:
- Sonos verlangt laut Anleitung eine öffentlich erreichbare https-Adresse als Redirect URI. Die Tailscale-Adresse ist https;
  lehnt Sonos sie ab, die Rückkehr-Adresse vorübergehend über `tailscale funnel` freigeben und danach wieder schließen.
- Kompass fragt Sonos nur, solange „Home“ offen ist (nach dem letzten Tippen 3 Minuten alle 10 s, danach jede Minute) und
  hört vor dem Tageslimit von Sonos selbst auf. Mitteilungen von Sonos (Webhooks) bräuchten eine öffentliche Adresse – deshalb fragt Kompass.
- „Stopp“ ist bei Sonos eine Pause. „Weiter“ springt beim Radio zum nächsten Sender, sonst zum nächsten Titel.

## Home Connect (Bosch, Siemens)

1. Auf https://developer.home-connect.com registrieren, unter **Applications** eine neue anlegen (OAuth Flow: *Authorization Code Grant Flow*).
2. **Redirect URI**: `…/api/home/oauth/homeconnect/callback` (siehe oben).
3. „Client ID“ und „Client Secret“ in `.env`: `HOMECONNECT_CLIENT_ID=…`, `HOMECONNECT_CLIENT_SECRET=…`, dann `kompass-update`.
4. Einstellungen → Allgemein → Home → Home Connect → **Verbinden**, mit dem Konto aus der Home-Connect-App anmelden.

Kompass liest nur (Berechtigung `IdentifyAppliance Monitor`): Waschmaschine, Trockner und Waschtrockner mit Zustand, Restzeit
und Fortschritt. Es hält dafür einen Ereignis-Strom offen – Änderungen erscheinen sofort, und das Tageslimit von Home Connect
(1000 Anfragen) wird kaum berührt.

## Senderlogos

Der Kompass-Rechner holt das Logo einmal von der Startseite des Senders und legt es in `data/home-logos/` ab (alle 30 Tage neu).
Die Logos gehören den Sendern und stehen deshalb nicht im Repo. Klappt das nicht, steht der Name des Senders im Knopf.
