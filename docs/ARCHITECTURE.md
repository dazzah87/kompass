# Architektur

```
 iPad (Wand, Safari-PWA) ─┐                        ┌─▶ Google / Microsoft / iCloud (lesen+schreiben, Abgleich 60 s) · iCal-Links (nur lesen)
 iPhones (PWA) ───────────┼─▶ Node-Server (Hono) ──┼─▶ Open-Meteo (Wetter, direkt vom Browser) · OpenStreetMap (Ort + Kartenbilder, über den Server)
 iOS-App/Kurzbefehle ─────┘   │  data/db.json      │
        ▲                     └─ SSE /api/stream ──┘  (Live-Updates an alle Geräte)
        └──────────────── Live-Änderungen ◀─────────
```

## Schichten

| Ordner | Inhalt | Regeln |
|---|---|---|
| `shared/` | Typen, Einstellungs-Schema, Farbpalette | rein, keine Abhängigkeiten zu Node/DOM |
| `server/` | `app.ts` (App-Fabrik), `config.ts` (Zeitzone), `auth.ts`, `store.ts` (Laden/Speichern), `writeAtomic.ts`, `people.ts` (Personen anlegen, Login ohne Hash), `schema.ts` (Aufbau, Startdaten), `migrations.ts` (alte Dateien anheben), `env.ts` (Kontext-Typ), `todoMaintenance.ts` (Aufgaben-Pflege, `maintainTodos`), `calendar.ts` (alle Quellen zusammen), `sourceStatus.ts` (Status und letzter guter Stand aller Kalenderquellen), `ical.ts` (iCal lesen), `routes/*` | jede Eingabe prüfen, jede Schreib-Route ruft `save(topic)` |
| `src/` | React-App: `components/`, `lib/` (reine Helfer), `hooks/` (Datenabruf, Live-Sync, Änderungen), `api.ts` (HTTP-Client) | Komponenten dünn, Logik in `lib/` |

## Kern und Zusätze

Kalender, Aufgaben, Listen, Schule, Vorfreude und Lokales sind der Kern. Musik (Radio, Plex), Cookidoo, „Kurz gemeldet“ und Vorlesen sind Zusätze: Jeder liegt je Schicht in einem eigenen Ordner (`server/addons/<name>/`, `shared/addons/<name>/`, `src/addons/<name>/`) mit seinen Routen, seiner Logik und seiner Oberfläche. Der Kern bindet einen Zusatz nur an wenigen genannten Stellen ein (Start des Servers, Routen-Sammlung, Schalter in den Einstellungen, Kacheln); `scripts/addons.test.ts` führt diese Liste und lässt sie nur schrumpfen. Ein neuer Zusatz bekommt seinen eigenen Ordner und greift nicht in andere Zusätze.

## Datenmodell (`shared/types.ts`)

- **Member** = Person der Familie (Name, Emoji, Personenfarbe). Kann ein Login haben oder nicht (Kinder).
- **User** = Login (Rolle `admin` | `member` | `display`), optional mit `memberId` verknüpft. `onboardedAt` steuert den Assistenten.
- **CalendarSource** = verknüpftes Kalender-Konto (Google, Outlook/Microsoft 365, iCloud, beliebiger iCal-Link), gehört einer Person, **max. 5 pro Person**. Die geheime URL bleibt serverseitig. Anbieter-Erkennung: `shared/providers.ts`.
- **SyncAccount** = per Anmeldung (Google/Microsoft, OAuth+PKCE) oder App-Passwort (iCloud/CalDAV) verbundenes Konto, lesen + schreiben, zählt zum 5er-Limit. Zugangsdaten nur in `SyncAccountPrivate.secret` (serverseitig). Adapter je Anbieter: `server/sync/*`. Termine daraus tragen `remote` (Verweis zum Bearbeiten).
- **Timetable** = Stundenplan einer Person (`periods`, `cells` mit Schlüssel „Tag-Stunde“), manuell gepflegt; A/B-Wochen: `cellsB` + `abStart` (Wechsel jede Woche, `weekLetter`).
- **geoCache** = nachgeschlagene Orte für die Karte im Termin (`server/geo.ts`, Nominatim): je Ortstext einmal, „nicht gefunden“ nach 7 Tagen neu; höchstens 1 Anfrage/s, nur beim Öffnen eines Termins. Kartenbilder holt der Server (eigene Kennung) und legt sie unter `data/tiles/` ab (mind. 7 Tage, max. 2000 Stück, übersteht Neustarts; ohne Netz das letzte Bild) – der Browser lädt nichts von fremden Seiten.
- **starTotals / rankSeen** = Gesamt-Sterne und höchste schon gefeierte Stufe je Person (Feier auf allen Geräten nur einmal); beim Löschen der Person mit entfernt.
- **holidayCache** = Feiertage (ein Land) und Schulferien (ein oder mehrere Länder, gleiche Ferien zusammengeführt) aus OpenHolidays; täglich erneuert, bleibt bei Netzausfall. Ohne Daten rechnet `shared/holidays.ts` die Feiertage aus. Im Kalender als `origin: 'holiday'`.
- **Member.photo** = Version des Fotos in `data/photos/<id>.jpg|png|webp` (Rechte 600), Prüfung per Magic Bytes (`shared/image.ts`).
- **LocalEvent** = im Dashboard angelegter Termin (bearbeitbar): `memberIds` (mehrere Personen, erste = Farbe), `repeat` + `repeatUntil` (Serie), `skip` (ausgelassene Tage), `pauseInHolidays` (Serie fällt in den Schulferien aus), `vacation` (Urlaub – Bereich „Vorfreude“). `shared/recurrence.ts` erzeugt die Vorkommen. Feed-Termine werden nur gelesen.
- **CalendarEvent** = was die App anzeigt (Feed, Demo oder Vorkommen eines LocalEvent; dann mit `local`).
- **Todo** mit `list`: `chores` (Aufgaben pro Person, Wiederholung täglich/an Schultagen/wöchentlich/monatlich), `todo`, `shopping`. Sterne: `todoLog` (je Aufgabe und Tag), `starTotals`.
- **Erinnerungen**: `User.reminders` (Vorlauf, meine/alle), `pushSubs` (Geräte, geheim, je an die Sitzung gebunden – endet sie, endet die Erinnerung), `vapid` (Schlüsselpaar, beim ersten Bedarf erzeugt), `remindersCheckedAt`. Der Server prüft jede Minute (`server/push/service.ts`, Versand `server/push/send.ts`, Logik rein in `shared/reminders.ts`), verschlüsselt nach RFC 8291 mit `node:crypto` (`server/push/crypto.ts`, gegen das RFC-Beispiel getestet) und entfernt Geräte, die der Push-Dienst als abgelaufen meldet (404/410). Ganztags-Termine, Feiertage und Geburtstage erinnern nicht.
- **Belohnungen** (`rewards`, `redemptions`, `shared/rewards.ts`): Eltern legen fest; Einlösen verbraucht „Sterne zum Einlösen“ (`starTotals` minus Eingelöstes), die Stufen zählen weiter alle. Eingelöstes hält Titel/Preis fest.
- **contacts** = „Lokales“ (`shared/contacts.ts`), Nummer nur Ziffern/Leerzeichen/`+ / - ( )`; Sprechzeiten `hours` und Adresse `address` (mehrzeiliger Text), Symbol `icon` (`''` = automatisch per `contactIcon`). Kein Anruf-Link.
- **Settings** (`shared/settings.ts`, Aufbau und Standardwerte in `shared/settings-types.ts`): familienweit, geprüft durch `mergeSettings()`. Gerätespezifisches (Design, Startansicht, Rastergröße) liegt im Browser (`src/lib/prefs.ts`).

Datei-Migrationen: `server/migrations.ts` – je Version ein Schritt in `STEPS` (abgeschlossene Schritte 1–24 in `server/migrationsLegacy.ts`) (v1 bis `DB_VERSION` in `server/schema.ts`), ein Test prüft Lückenlosigkeit. Schreiben erfolgt atomar (tmp + rename), Rechte 600.

## Laufzeit und Betrieb

- **Node 26 LTS** (mind. 22.18). Der Server ist TypeScript und läuft **ohne Build-Schritt und ohne Zusatzpaket**: Node entfernt die Typen selbst (`node server/index.ts`). Dafür: relative Imports mit `.ts`, nur löschbare Syntax (`erasableSyntaxOnly`), `import type` (`verbatimModuleSyntax`).
- Server-Abhängigkeiten nur `hono`, `@hono/node-server`, `node-ical`, `date-fns`; React & Co. sind Build-Werkzeuge (devDependencies), die Oberfläche wird von Vite gebündelt.
- `.env` liest Node selbst (`process.loadEnvFile`); gesetzte Umgebungsvariablen haben Vorrang.
- **Eine Zeitzone:** `server/config.ts` liest `TZ` (Standard `Europe/Berlin`, unbekannte Zone ⇒ Hinweis + Berlin) und stellt den ganzen Server-Prozess darauf ein – auch wenn der Server-Rechner anders eingestellt ist. Ortsdaten rechnen Server und `shared/` als Text `YYYY-MM-DD` über `shared/zone.ts` (`localDay`, `mondayKey`, `addDay`; „heute“ = `today()` aus `config.ts`), nie über `toISOString()` (= UTC-Tag). Die App rechnet in der Zeit des Geräts.
- **Termine für alle Ansichten** kommen über einen Weg: Server `getEvents` (`server/calendar.ts`: Links, Sync, eigene Termine, Feiertage, Geburtstage) – genutzt von `/api/events`, Suche, Erinnerungen und Wochenvorschau. Feiertage/Schulferien an einem Tag erkennen alle über `holidaysOn`/`isSchoolHoliday` (`shared/holidays.ts`).
- **Schreiben:** Änderungen speichert `save()` gebündelt nach 300 ms. Reine Statusfelder (zuletzt abgeglichen, Push zugestellt, Erinnerungen geprüft) nur über `saveLater()` – höchstens alle 10 Min., beim nächsten echten Speichern oder beim Beenden.
- **Hintergrundaufgaben** laufen nur über `startJob` (`server/schedule.ts`, Zustand in `server/jobs.ts`): nie doppelt, Fehler mit Grund im Protokoll, Stand unter Verwaltung → Zustand.
- **Geheimnisse in db.json** stehen in einer Liste (`server/sealed.ts`) und werden beim Speichern verschlüsselt (`server/secretBox.ts`).
- **Nächtliches Update** (nur Linux, `AUTO_UPDATE=1`): systemd-Zeitplan um 4 Uhr, `scripts/auto-update.sh`; Fehlschläge meldet das Zahnrad (`server/autoUpdate.ts`).
- **Zustand:** `GET /api/health` → `{ok, startedAt}` (angemeldet zusätzlich Version und Git-Stand; `npm run service:status`, `scripts/update.sh`).
- **Sicherungen** (`server/backup.ts`): täglich eine Kopie von `db.json` in `data/backups/` (14 bleiben), vor jedem Datenstand-Update zusätzlich `vor-update-v<N>-….json`. Diese einmaligen Kopien und die vom Zurückspielen (`vor-wiederherstellung-…`, samt Fotos und beiseitegelegtem Schlüssel) bleiben 60 Tage, die neuesten 3 je Art immer (`pruneOneTimeCopies`, läuft mit der täglichen Sicherung). Ist `db.json` defekt, wird sie beiseitegelegt und die neueste lesbare Sicherung geladen.
- **Downgrade-Schutz:** Stammt `db.json` aus einer neueren Version, startet der Server nicht (statt Felder zu verlieren) und sagt, was zu tun ist. Ebenso bei einer Datei ohne bekannte Datenversion (nicht aus Kompass oder beschädigt; `migrate` in `server/migrations.ts`).

## Rollen

| | Superadmin | Elternteil | Wand-Display |
|---|---|---|---|
| Termine, Aufgaben, Listen | ✓ | ✓ | abhaken, „Mein Tag“, Belohnungen einlösen; Anlegen/Ändern/Löschen nur mit Eltern-PIN (oder Schalter „Kinder dürfen anlegen“ fürs Anlegen) |
| Personen, Kalender, Einstellungen | ✓ | ✓ | nur Design – mit Eltern-PIN 2 Min. wie Eltern (nie Admin, PIN nicht änderbar) |
| Logins verwalten, Sicherung | ✓ | – | – |

## Sicherheit

- Passwörter: scrypt nach OWASP (N=2^17, r=8, p=1), min. 10 Zeichen; ältere Hashes (N=2^15) gelten weiter und werden beim nächsten Login still erneuert (`needsRehash` in `server/passwords.ts`). Die scrypt-Ableitung selbst steht in `server/kdf.ts` (gemeinsam mit der Sicherung am zweiten Ort). Sitzungen serverseitig (sha256 des Tokens gespeichert), widerrufbar, gleitende Laufzeit; auch API-Tokens verfallen (1 Jahr ohne Benutzung).
- Eingaben: Form je Route zentral (`server/validate.ts`, nur beschriebene Felder; falscher Typ oder unbekannter Wert ⇒ 400 mit dem Feldnamen, nie still weglassen), Inhalt in der Route; Fehler immer als `{error}` (`app.onError`), Unerwartetes nur ins Protokoll.
- `/api/health` ohne Anmeldung nur `{ok, startedAt}`; Version/Git-Stand nur angemeldet.
- Sicherung am zweiten Ort: AES-256-GCM, Schlüssel per scrypt aus `BACKUP_PASSWORD` (OWASP-Werte, stehen im Dateikopf `KOMPASS2` und sind über den Prüfwert geschützt; alte `KOMPASS1`-Dateien bleiben lesbar), eigener Salt/IV je Datei; Rechnen im Hintergrund (`server/offsiteCrypto.ts` über `server/kdf.ts`).
- Eltern-PIN fürs Wand-iPad (ein Modul: `server/parentPin.ts`, Route nur HTTP): scrypt wie Passwörter (alter Hash wird beim nächsten Entsperren erneuert), nicht im Export; Entsperren gebremst wie der Login (5 Fehlversuche ⇒ 1, 2, 4 … Min.); Eltern-Modus nur im Speicher je Sitzung, 2 Min., Server prüft jede geschützte Route (403 `{pin: true}`); Tastenfeld jedes Mal gemischt.
- Testbetrieb (`KOMPASS_E2E=1`): Routen zum Zurücksetzen gibt es nur dann und nur für Admins.
- Cookies: HttpOnly, SameSite=Lax, Secure unter HTTPS. CSRF: `Sec-Fetch-Site`/Origin-Prüfung bei Cookie-Schreibzugriffen.
- Login-Bremse (`server/throttle.ts` Zähler, `server/credentials.ts` Prüfen, `server/clientIp.ts` Adresse): 5 Fehlversuche je Benutzer und Gerät, 30 je Benutzer insgesamt, 20 je IP; Fehlversuche bleiben einen Tag stehen, die Sperre steigt 1, 2, 4 … 60 Min. Ein Fremder sperrt so nur sein eigenes Gerät, nicht das richtige Passwort der Familie. Höchstens 4 Passwort-/PIN-Prüfungen gleichzeitig zugelassen, davon rechnen höchstens 2 zugleich (`server/kdf.ts`, geteilt mit der Sicherung am zweiten Ort). `X-Forwarded-For` (letzter Eintrag) gilt nur, wenn die Verbindung von localhost kommt (`tailscale serve`, Caddy) oder mit `TRUST_PROXY=1` aus dem eigenen Netz. Ersteinrichtung: nur je Gerät gebremst, wer direkt am Server-Rechner arbeitet (localhost), nie.
- Ersteinrichtung nur mit Einmal-Code (80 Bit) aus dem Server-Log, ebenfalls gebremst; gleichzeitige Anfragen erzeugen nur einen Admin.
- Sitzungs-Cookies werden bei Nutzung verlängert; widerrufene Sitzungen beenden auch die Live-Verbindung.
- Feeds: nur `https://`, keine privaten Adressen. Die IP wird **beim Verbindungsaufbau** geprüft (`guardedLookup`, schützt vor DNS-Rebinding), 10 MB-Limit, 15 s ohne Daten bzw. 30 s insgesamt, Weiterleitungen geprüft.
- Push: Abo-Adressen nur bei den Push-Diensten von Apple, Google, Mozilla, Microsoft (`isPushEndpoint`, sonst könnte ein Abo den Server beliebige Adressen aufrufen lassen); Schlüssel und Abos nie im Export.
- Strenge CSP und Security-Header (`server/app.ts`).
- Größenlimit für Anfragen: 256 KB JSON, 2 MB Fotos – auch ohne Größenangabe (gestreamt), sonst 413.
- HSTS unter HTTPS; `Cross-Origin-Resource-Policy: same-origin`.
- GitHub Actions auf feste Commits gepinnt; CI bricht bei hohen/kritischen `npm audit`-Funden ab.

## Bereich „Vorfreude“

`shared/vacation.ts` (rein) baut aus den Kalender-Einträgen eines Jahres (`GET /api/events`, bis 400 Tage) einen Tagesplan: Urlaub
(`LocalEvent.vacation` oder Ganztags-Termin mit „Urlaub“ im Titel), Schulferien/Feiertage (`origin: 'holiday'`), Geburtstage.
Daraus: Brückentage (1–2 Arbeitstage zwischen freien Tagen mit Feiertag ⇒ ≥ 4 Tage frei), Schulferien mit/ohne Urlaub,
Urlaubstage je Person (`shared/leave.ts`: Anspruch + Resturlaub aus `Member.leave`, verplante Tage aus dem Kalender). Oberfläche: `src/components/vacation/*` (nur geladen, wenn geöffnet), Schalter `settings.features.vacation`.

## Live-Sync

Online-Kalender: `server/sync/service.ts` fragt jede Minute alle Konten ab (Token: `server/sync/auth.ts`, Umwandlung: `server/sync/toEvent.ts`, Schreiben: `server/sync/write.ts`; bremst ein Anbieter, pausiert der Abgleich je Kalender 2, 4, 8 … 30 Min., `server/sync/backoff.ts`, siehe `docs/SYNC.md`); ändert sich etwas, folgt `notify('events')`.

`save('todos')` → `bus.emit` → SSE-Event `change: todos` → Clients invalidieren passende React-Query-Schlüssel (`src/hooks/live.ts → AFFECTS`).
Herzschlag: Der Server schickt alle 25 s `ping`; bleibt jedes Lebenszeichen 60 s aus (z. B. Safari nach WLAN-Wechsel oder Ruhezustand, ohne Fehlermeldung), baut die App die Verbindung neu auf – auch sofort beim Aufwachen (`shared/live.ts`).
