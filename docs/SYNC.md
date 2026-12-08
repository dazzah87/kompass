# Kalender-Sync (lesen + schreiben)

Kompass kann Termine **direkt** in Google, Outlook/Hotmail und iCloud anlegen, ändern und löschen.
Änderungen von außen (z. B. am iPhone eingetragen) erscheinen nach spätestens **1 Minute** auf allen Geräten.

| Anbieter | Anmeldung | Einrichtung |
|---|---|---|
| Google / Gmail | „Mit Google anmelden“ | einmalig eigener Zugang (Abschnitt 1) |
| Outlook / Hotmail / Microsoft 365 | „Mit Microsoft anmelden“ | einmalig eigener Zugang (Abschnitt 2) |
| iCloud | Apple-ID + **app-spezifisches Passwort** | keine (Abschnitt 3) |
| Andere (Nextcloud, mailbox.org …) | CalDAV-Adresse + Passwort | keine |
| Nur lesen | geheimer iCal-Link | keine (siehe SETUP-macOS.md) |

Google und Microsoft erlauben Schreibzugriff nur über einen **eigenen Zugang** (Client-ID + Secret), den du einmal kostenlos anlegst.
Die Zugangsdaten liegen nur in `.env` auf dem Kompass-Server; Anmelde-Tokens und App-Passwörter nur in `data/db.json` und den Sicherungen – dort **verschlüsselt** mit dem Schlüssel `data/secret.key` (`server/secretBox.ts`), nie in Antworten. Der Schlüssel liegt nicht in `data/backups/`; die Sicherung am zweiten Ort nimmt ihn (selbst verschlüsselt) mit. Ohne passenden Schlüssel müssen alle Konten neu verbunden werden.

## 0. Adresse festlegen

Google/Microsoft schicken dich nach der Anmeldung an eine **feste Adresse** zurück. Zwei Wege:

- **Einfach (nur wenn Kompass auf dem Mac läuft):** Konten **am Mac** im Browser unter `http://localhost:8787` verbinden. Dann gilt
  `http://localhost:8787/api/sync/oauth/google/callback` bzw. `…/microsoft/callback`.
- **Von überall (iPad/iPhone):** in `.env` `PUBLIC_URL=https://kompass.tailxxxx.ts.net` setzen (Adresse aus `tailscale serve status`).
  Dann gilt `https://kompass.tailxxxx.ts.net/api/sync/oauth/google/callback` usw.

Die genauen Adressen zeigt Kompass als Admin unter Einstellungen → **Kalender** → bei der Person **Kalender verbinden**.

## 1. Google

1. [console.cloud.google.com](https://console.cloud.google.com) → neues Projekt „Kompass“.
2. **APIs & Dienste → Bibliothek** → „Google Calendar API“ → Aktivieren.
3. **Google Auth Platform → Branding**: App-Name „Kompass“, Support- und Kontakt-E-Mail → Speichern.
4. **Zielgruppe (Audience)**: Extern → bei Testnutzern die Google-Konten der Familie eintragen.
5. **Clients → Client erstellen** → Typ **Webanwendung** → bei „Autorisierte Weiterleitungs-URIs“ die Adresse aus Abschnitt 0 eintragen → Erstellen.
6. Client-ID und Secret in `.env`: `GOOGLE_CLIENT_ID=…` und `GOOGLE_CLIENT_SECRET=…`, Server neu starten.
7. **Wichtig:** Zielgruppe → **App veröffentlichen** („In Produktion“). Im Status „Test“ läuft die Anmeldung nach **7 Tagen** ab.
   Eine Prüfung durch Google ist für die Familie (< 100 Nutzer) nicht nötig; beim Anmelden erscheint dann einmal
   „Google hat diese App nicht überprüft“ → *Erweitert* → *Weiter zu Kompass*.
   Steht beim Anmelden noch „wird getestet“, ein paar Minuten warten und das Konto in Kompass mit **Neu anmelden** erneuern.

## 2. Microsoft (Outlook, Hotmail, Live, Microsoft 365)

1. [entra.microsoft.com](https://entra.microsoft.com) (mit dem Hotmail-/Outlook-Konto anmelden) → **App-Registrierungen → Neue Registrierung**.
2. Name „Kompass“; Kontotypen: **Konten in beliebigen Organisationsverzeichnissen und persönliche Microsoft-Konten**.
3. Umleitungs-URI: Plattform **Web**, Adresse aus Abschnitt 0 → Registrieren.
4. Übersicht: **Anwendungs-ID (Client)** kopieren → `MICROSOFT_CLIENT_ID=…`
5. **Zertifikate & Geheimnisse → Neuer geheimer Clientschlüssel** (24 Monate) → den **Wert** (nicht die ID) → `MICROSOFT_CLIENT_SECRET=…`
6. **API-Berechtigungen**: Microsoft Graph → Delegiert → `Calendars.ReadWrite` und `offline_access` hinzufügen.
7. Server neu starten. Der Schlüssel läuft nach der gewählten Zeit ab – Kalender-Erinnerung setzen.

## 3. iCloud

Apple bietet keine Anmeldung für fremde Apps, nur CalDAV mit einem **app-spezifischen Passwort**
(Zwei-Faktor-Authentifizierung muss an sein):

1. [account.apple.com](https://account.apple.com) → Anmelden und Sicherheit → **App-spezifische Passwörter** → „+“ → Name „Kompass“.
2. In Kompass: Kalender verbinden → **iCloud** → Apple-ID + dieses Passwort.

Das Passwort kann jederzeit dort widerrufen werden. Serientermine aus iCloud lassen sich in Kompass ansehen und
einzeln löschen; **ändern** bitte in der Kalender-App (Apple-Serien sind zu komplex für eine sichere Bearbeitung).

## So funktioniert's

- Neuer Termin: Hat die angemeldete Person **ein** Konto, landet er dort. Bei **mehreren** fragt Kompass jedes Mal, wohin.
  „Nur in Kompass“ geht immer (z. B. für Kinder ohne Konto).
- Für wen: Termine eines Kontos gehören der Person, unter der es verbunden ist. Im Termin lässt sich **„Für wen? (nur in Kompass)“**
  ändern (z. B. Elternteil + Kind) – gespeichert nur in Kompass (`eventPeople`, `shared/eventPeople.ts`), der Online-Kalender bleibt unverändert.
  Bei Serien wahlweise **„Nur dieser Termin“** oder **„Ganze Serie“** (gilt dann für alle Termine der Serie; einzeln geänderte folgen wieder der Serie). Genauso bei **Kalender-Links** (iCal): dort in der Termin-Ansicht, Antippen speichert sofort.
  Am Wand-iPad nur mit Eltern-PIN.
- Pro Konto: Kalender ein-/ausblenden und „Neue Termine speichern in“ wählen (Pfeil am Konto).
- Abgleich: alle 60 s für 1 Woche zurück bis 8 Wochen voraus; Änderungen werden per Live-Verbindung sofort an alle Geräte gemeldet.
- Bremst der Anbieter (zu viele Abfragen, 429) oder ist er gestört (5xx), pausiert Kompass den Abgleich dieses Kalenders: 2, 4, 8 … höchstens 30 Minuten, oder so lange, wie der Anbieter verlangt (höchstens 1 Stunde). Der letzte Stand bleibt sichtbar. Klappt ein Konto 30 Minuten lang nicht, erscheint ein Hinweis am Zahnrad.
- Fehler (z. B. Passwort widerrufen) stehen rot am Konto; **Neu anmelden** behebt abgelaufene Google/Microsoft-Zugänge.

Code: `server/sync/` (je Anbieter ein Adapter, `service.ts` Cache + Abgleich), Routen `server/routes/sync.ts`.
