# Bereich „HomeKit“: Sonos, Radio, Waschmaschine und Trockner

„HomeKit“ ist anfangs aus. Einschalten: Einstellungen → Funktionen → **HomeKit**. Das Radio (rbb24 Inforadio,
radioeins, JAM FM, 94,3 rs2) spielt sofort auf dem Gerät, auf dem man es antippt – dafür braucht es keine Verbindung.
Läuft das Radio auf dem Gerät, zeigt Safari (iPad, iPhone, Mac) oben in der Musik-Karte **AirPlay**: Antippen öffnet die
Apple-Auswahl der Boxen im WLAN (auch Sonos mit AirPlay 2). Der Kompass-Rechner ist dafür nicht nötig.
Für Sonos und Home Connect braucht der Kompass-Rechner je einen kostenlosen **Entwicklerzugang** (einmalig, 10 Minuten).

Beide Dienste laufen über ihre offizielle Cloud. Der Kompass-Rechner muss also **nicht** im Heimnetz stehen
(die Seedbox reicht, Zugang nur über Tailscale). Tokens liegen verschlüsselt in `data/db.json` (wie die Kalender-Konten,
`server/secretBox.ts`). **Trennen** in Kompass löscht nur die Tokens hier – der Zugang beim Anbieter bleibt bestehen.
Ganz entziehen: im Sonos-Konto bzw. in der Home-Connect-App unter den verbundenen Apps Kompass entfernen.

## Rückkehr-Adresse

Beide Dienste schicken nach der Anmeldung zurück an
`https://<deine-tailscale-adresse>/api/home/oauth/sonos/callback` bzw. `…/api/home/oauth/homeconnect/callback`.
Damit das immer dieselbe Adresse ist, in `.env` `PUBLIC_URL=https://<deine-tailscale-adresse>` setzen (wie beim Kalender-Sync, `docs/SYNC.md`).

## Sonos

1. Auf https://developer.sonos.com ein (kostenloses) Entwicklerkonto anlegen und anmelden.
2. **Control Integrations** → **New control integration**: Name (z. B. „Kompass“) und Beschreibung eintragen → **Continue**.
3. Einen Namen für den Schlüssel (**Key Name**) eingeben und als **Redirect URI** die Rückkehr-Adresse oben eintragen
   (`…/api/home/oauth/sonos/callback`). Ein „Event Callback URL“ ist nicht nötig (Kompass fragt selbst nach). **Save**.
4. Den angezeigten **Key** und das **Secret** in `.env` eintragen: `SONOS_CLIENT_ID=<Key>` und `SONOS_CLIENT_SECRET=<Secret>`,
   dann `kompass-update` (startet neu).
5. Einstellungen → Funktionen → HomeKit → Sonos → **Verbinden**, mit dem Sonos-Konto anmelden.

Hinweise:
- Sonos verlangt laut Anleitung eine öffentlich erreichbare https-Adresse als Redirect URI. Die Tailscale-Adresse ist https;
  lehnt Sonos sie ab, die Rückkehr-Adresse vorübergehend über `tailscale funnel` freigeben und danach wieder schließen.
- Kompass fragt Sonos nur, solange „HomeKit“ offen ist (nach dem letzten Tippen 3 Minuten alle 10 s, danach jede Minute) und
  hört vor dem Tageslimit von Sonos selbst auf. Mitteilungen von Sonos (Webhooks) bräuchten eine öffentliche Adresse – deshalb fragt Kompass.
- „Stopp“ ist bei Sonos eine Pause. „Weiter“ springt beim Radio zum nächsten Sender, sonst zum nächsten Titel.

## Home Connect (Bosch, Siemens)

1. Auf https://developer.home-connect.com registrieren. Bei **Default Home Connect User Account for Testing** die E-Mail
   des Kontos aus der Home-Connect-App eintragen – **nur Kleinbuchstaben**, sonst klappt die Anmeldung später nicht.
2. https://developer.home-connect.com/applications → **Register Application**:
   - **Application ID**: z. B. „Kompass“
   - **OAuth Flow**: *Authorization Code Grant Flow*
   - **Redirect URI**: `…/api/home/oauth/homeconnect/callback` (siehe oben)
3. Danach unter **Details** „Client ID“ und „Client Secret“ ablesen und in `.env` eintragen: `HOMECONNECT_CLIENT_ID=…`,
   `HOMECONNECT_CLIENT_SECRET=…`, dann `kompass-update`.
4. **Im Entwicklerportal abmelden** (sonst meldet Home Connect beim Verbinden „unauthorized_client“) und **15 Minuten warten** –
   so lange braucht eine Änderung im Portal.
5. Einstellungen → Funktionen → HomeKit → Home Connect → **Verbinden**, mit dem Konto aus der Home-Connect-App anmelden.

Kompass liest nur (Berechtigung `IdentifyAppliance Monitor`): Waschmaschine, Trockner und Waschtrockner mit Zustand, Restzeit
und Fortschritt. Es hält dafür einen Ereignis-Strom offen – Änderungen erscheinen sofort, und das Tageslimit von Home Connect
(1000 Anfragen) wird kaum berührt.

## Senderlogos

Der Kompass-Rechner holt das Logo einmal von der Startseite des Senders und legt es in `data/home-logos/` ab (alle 30 Tage neu).
Die Logos gehören den Sendern und stehen deshalb nicht im Repo. Klappt das nicht, steht der Name des Senders im Knopf.
