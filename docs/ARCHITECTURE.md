# Architektur

```
 iPad (Wand, Safari-PWA) ─┐                        ┌─▶ Google / Microsoft / iCloud (lesen+schreiben, Abgleich 60 s) · iCal-Links (nur lesen)
 iPhones (PWA) ───────────┼─▶ Node-Server (Hono) ──┼─▶ Open-Meteo (Wetter, direkt vom Browser)
 iOS-App/Kurzbefehle ─────┘   │  data/db.json      │
        ▲                     └─ SSE /api/stream ──┘  (Live-Updates an alle Geräte)
        └──────────────── Live-Änderungen ◀─────────
```

## Schichten

| Ordner | Inhalt | Regeln |
|---|---|---|
| `shared/` | Typen, Einstellungs-Schema, Farbpalette | rein, keine Abhängigkeiten zu Node/DOM |
| `server/` | `app.ts` (App-Fabrik), `auth.ts`, `store.ts` (Laden/Speichern), `schema.ts` (Aufbau + Migration), `calendar.ts`, `routes/*` | jede Eingabe prüfen, jede Schreib-Route ruft `save(topic)` |
| `src/` | React-App: `components/`, `lib/` (reine Helfer), `hooks.ts` (Datenabruf), `api.ts` (HTTP-Client) | Komponenten dünn, Logik in `lib/` |

## Datenmodell (`shared/types.ts`)

- **Member** = Person der Familie (Name, Emoji, Pastellfarbe). Kann ein Login haben oder nicht (Kinder).
- **User** = Login (Rolle `admin` | `member` | `display`), optional mit `memberId` verknüpft. `onboardedAt` steuert den Assistenten.
- **CalendarSource** = verknüpftes Kalender-Konto (Google, Outlook/Microsoft 365, iCloud, beliebiger iCal-Link), gehört einer Person, **max. 5 pro Person**. Die geheime URL bleibt serverseitig. Anbieter-Erkennung: `shared/providers.ts`.
- **SyncAccount** = per Anmeldung (Google/Microsoft, OAuth+PKCE) oder App-Passwort (iCloud/CalDAV) verbundenes Konto, lesen + schreiben, zählt zum 5er-Limit. Zugangsdaten nur in `SyncAccountPrivate.secret` (serverseitig). Adapter je Anbieter: `server/sync/*`. Termine daraus tragen `remote` (Verweis zum Bearbeiten).
- **Timetable** = Stundenplan einer Person (`periods`, `cells` mit Schlüssel „Tag-Stunde“), manuell gepflegt.
- **holidayCache** = Feiertage (ein Land) und Schulferien (ein oder mehrere Länder, gleiche Ferien zusammengeführt) aus OpenHolidays; täglich erneuert, bleibt bei Netzausfall. Ohne Daten rechnet `shared/holidays.ts` die Feiertage aus. Im Kalender als `origin: 'holiday'`.
- **Member.photo** = Version des Fotos in `data/photos/<id>.jpg|png|webp` (Rechte 600), Prüfung per Magic Bytes (`shared/image.ts`).
- **LocalEvent** = im Dashboard angelegter Termin (bearbeitbar): `memberIds` (mehrere Personen, erste = Farbe), `repeat` + `repeatUntil` (Serie), `skip` (ausgelassene Tage). `shared/recurrence.ts` erzeugt die Vorkommen. Feed-Termine werden nur gelesen.
- **CalendarEvent** = was die App anzeigt (Feed, Demo oder Vorkommen eines LocalEvent; dann mit `local`).
- **Todo** mit `list`: `chores` (Aufgaben pro Person, Wiederholung täglich/wöchentlich), `todo`, `shopping`.
- **Settings** (`shared/settings.ts`): familienweit, geprüft durch `mergeSettings()`. Gerätespezifisches (Design, Startansicht, Rastergröße) liegt im Browser (`src/lib/prefs.ts`).

Datei-Migrationen: `server/schema.ts → migrate()` (v1 → … → v7). Schreiben erfolgt atomar (tmp + rename), Rechte 600.

## Rollen

| | Superadmin | Elternteil | Wand-Display |
|---|---|---|---|
| Termine, Aufgaben, Listen | ✓ | ✓ | ✓ |
| Personen, Kalender, Einstellungen | ✓ | ✓ | nur Design |
| Logins verwalten, Sicherung | ✓ | – | – |

## Sicherheit

- Passwörter: scrypt (N=32768), min. 10 Zeichen. Sitzungen serverseitig (sha256 des Tokens gespeichert), widerrufbar, gleitende Laufzeit.
- Cookies: HttpOnly, SameSite=Lax, Secure unter HTTPS. CSRF: `Sec-Fetch-Site`/Origin-Prüfung bei Cookie-Schreibzugriffen.
- Login-Bremse: 5 Fehlversuche pro Benutzer, 20 pro IP (nicht für localhost, damit hinter `tailscale serve` kein Vertipper alle aussperrt). Hinter Proxy (`TRUST_PROXY=1`) zählt der **letzte** `X-Forwarded-For`-Eintrag.
- Ersteinrichtung nur mit Einmal-Code (80 Bit) aus dem Server-Log, ebenfalls gebremst; gleichzeitige Anfragen erzeugen nur einen Admin.
- Sitzungs-Cookies werden bei Nutzung verlängert; widerrufene Sitzungen beenden auch die Live-Verbindung.
- Feeds: nur `https://`, keine privaten Adressen. Die IP wird **beim Verbindungsaufbau** geprüft (`guardedLookup`, schützt vor DNS-Rebinding), 10 MB-Limit, 15 s Timeout, Weiterleitungen geprüft.
- Strenge CSP und Security-Header (`server/app.ts`).

## Live-Sync

Online-Kalender: `server/sync/service.ts` fragt jede Minute alle Konten ab; ändert sich etwas, folgt `notify('events')`.

`save('todos')` → `bus.emit` → SSE-Event `change: todos` → Clients invalidieren passende React-Query-Schlüssel (`src/hooks.ts → AFFECTS`).
