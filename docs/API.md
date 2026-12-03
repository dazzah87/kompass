# REST-API (für iOS-App, Kurzbefehle, Automationen)

Basis: `https://<server>/api`. JSON rein/raus. Datentypen: `shared/types.ts`.

## Anmeldung

```bash
# App/Kurzbefehl: Token holen (oder in der App: Einstellungen → Mein Konto → API-Schlüssel)
curl -X POST https://<server>/api/auth/token -H 'Content-Type: application/json' \
  -d '{"username":"nutzer1","password":"…","name":"iPhone Kurzbefehle"}'
# → {"token":"pk_…","id":"…","user":{…}}

curl https://<server>/api/todos -H 'Authorization: Bearer pk_…'
```

Browser nutzen ein Cookie (`/api/auth/login`). Tokens laufen nicht ab, sind aber unter „Mein Konto“ widerrufbar.

## Endpunkte

| Methode | Pfad | Rolle | Zweck |
|---|---|---|---|
| GET | `/auth/status` | – | `{setupRequired, user}` |
| POST | `/auth/login`, `/auth/token`, `/auth/logout` | – | Anmeldung |
| GET | `/me` · PUT `/me/profile` · POST `/me/onboarded` | alle | eigenes Konto, Profil (Name/Emoji/Farbe) |
| PUT | `/me/password` · GET/DELETE `/me/sessions[/:id]` · POST `/me/tokens` | Eltern | Konto-Sicherheit |
| GET/PUT | `/settings` | alle (Display: nur `theme`) | Familien-Einstellungen |
| GET/POST/PATCH/DELETE | `/members[/:id]` | Eltern | Personen |
| GET/POST/PATCH/DELETE | `/calendars[/:id]` | Eltern | Kalender-Konten `{provider, account, url, memberId}` (max. 5/Person) |
| POST | `/calendars/test` · `/calendars/refresh` | Eltern / alle | Link prüfen, neu abgleichen |
| GET | `/events?from=ISO&to=ISO` | alle | alle Termine (max. 100 Tage) |
| POST/PATCH/DELETE | `/events[/:id]` | alle | eigene Termine `{title, start, end, allDay, memberIds[], repeat, repeatUntil, location, notes}` |
| POST / DELETE | `/events/:id/skip` `{date}` · `/events/:id/skip/:date` | alle | ein Vorkommen einer Serie auslassen / wiederherstellen |
| GET/POST/PATCH/DELETE | `/todos[/:id]` | alle | `list`: `chores`/`todo`/`shopping`; `{done:true}` hakt ab |
| POST | `/todos/clear-done` | alle | erledigte einer Liste entfernen |
| GET | `/search?q=…` | alle | `{events, todos, meals}` |
| GET/PUT | `/meals` · `/meals/:date/:slot` | alle | Essensplan |
| GET | `/stream` | alle | Server-Sent Events: `change` mit Bereich (`todos`, `events`, …) |
| GET/POST/PATCH/DELETE | `/users[/:id]`, POST `/users/:id/revoke` | Admin | Logins |
| GET | `/admin/export` | Admin | JSON-Sicherung (ohne Passwörter) |

**Ganztägige Termine**: `start`/`end` als `YYYY-MM-DD`, Ende **exklusiv** (ein Tag: `2026-12-24` bis `2026-12-25`). Sonst ISO-Zeitstempel.
**Serien**: `repeat` = `none|daily|weekly|biweekly|monthly|yearly`, `repeatUntil` = `YYYY-MM-DD` (inklusive) oder `null`. `GET /events` liefert die einzelnen Vorkommen; das Feld `local` enthält die Serie.
**Kalender-Anbieter**: `provider` = `google|outlook|icloud|ics` (bei `ics` wird ein bekannter Link automatisch erkannt).

## Beispiel: Kurzbefehl „Auf die Einkaufsliste“

Aktion „Inhalte von URL abrufen“: `POST https://<server>/api/todos`, Header `Authorization: Bearer pk_…`, JSON `{"title": <Diktierter Text>, "list": "shopping"}`.
