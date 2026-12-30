# REST-API (für iOS-App, Kurzbefehle, Automationen)

Basis: `https://<server>/api`. JSON rein/raus. Datentypen: `shared/types.ts`.

## Anmeldung

```bash
# App/Kurzbefehl: Token holen (oder in der App: Einstellungen → Erweitert → Verwaltung → API-Schlüssel)
curl -X POST https://<server>/api/auth/token -H 'Content-Type: application/json' \
  -d '{"username":"nutzer1","password":"…","name":"iPhone Kurzbefehle"}'
# → {"token":"pk_…","id":"…","user":{…}}

curl https://<server>/api/todos -H 'Authorization: Bearer pk_…'
```

Browser nutzen ein Cookie (`/api/auth/login`). Tokens verfallen nach einem Jahr ohne Benutzung (jede Benutzung verlängert) und sind unter Einstellungen → Konto widerrufbar.

## Endpunkte

> **Wand-iPad (Kinder):** Termine anlegen/ändern/löschen, Aufgaben ändern, Aufräumen und Eltern-Bereiche antworten ohne Eltern-Modus mit `403 {error, pin: true}` – die App fragt dann nach der Eltern-PIN (`POST /pin/unlock`) und wiederholt die Aktion. Jede erfolgreiche Änderung im Eltern-Modus verlängert ihn wieder auf 2 Minuten; die Antwort trägt dann den Kopf `X-Parent-Left` (Restzeit in ms), damit die App die Anzeige nachzieht.

| Methode | Pfad | Rolle | Zweck |
|---|---|---|---|
| GET | `/auth/status` | – | `{setupRequired, user}` |
| GET | `/health` | – | `{ok, startedAt, remindersAt}` (`remindersAt` = zuletzt ganz durchgelaufene Erinnerungsprüfung, `null` seit dem Start noch keine; `ok: false` mit 503 = db.json lässt sich nicht speichern, z. B. Platte voll); angemeldet zusätzlich `{version, commit, date}` (`commit`/`date` = Git-Stand, ohne git `null`) – Zustand für `npm run service:status` und `npm run update` (Startzeit beweist den Neustart) |
| POST | `/auth/setup` `{setupCode, username, displayName, password, profile?}` | – | Ersteinrichtung (nur einmal, Code aus dem Server-Log); `profile` = `calendar`/`toddler`/`school` schaltet passende Bereiche an (`shared/setupProfiles.ts`) |
| POST | `/auth/login`, `/auth/token`, `/auth/logout` | – | Anmeldung |
| GET | `/me` · PUT `/me/profile` · POST `/me/onboarded` | alle | eigenes Konto, Profil (Name/Emoji/Farbe) |
| PUT | `/me/password` · GET/DELETE `/me/sessions[/:id]` · POST `/me/tokens` | Eltern | Konto-Sicherheit |
| PUT | `/me/reminders` `{lead, scope, weekly, weeklyAt, trips}` | Eltern | Erinnerungen: `lead` Minuten vor Beginn (0, 5, 15, 30, 60, 120), `scope` `mine` (eigene + Kinder + Familie) oder `all` (gilt auch für Aufgaben), `weekly` = Wochenvorschau sonntags um `weeklyAt` (HH:MM, Standard 18:00), `trips` = Hinweis am Vorabend einer Dienstreise; Unbekanntes ⇒ 15/`mine`/an/18:00/an |
| GET | `/push/key` | Eltern | öffentlicher VAPID-Schlüssel `{publicKey}` für `pushManager.subscribe` |
| GET/POST/DELETE | `/push/subscriptions[/:id]` | Eltern | eigene Geräte mit Erinnerungen; POST = `PushSubscription.toJSON()` (`endpoint` nur bei Apple/Google/Mozilla/Microsoft, max. 10 Geräte), Antwort ohne Adresse/Schlüssel. Ein Gerät gehört zur **Anmeldung**, mit der es eingeschaltet wurde: Abmelden, Passwortwechsel, Ablauf oder Rolle „Wand-Display“ beenden seine Erinnerungen |
| POST | `/client-error` `{message, stack, view, version}` | alle | Absturz in der App (Fehlergrenze) ⇒ eine Zeile `[app-fehler] …` im Server-Log; je Sitzung höchstens 10 in 10 Min., bleibt auf dem Rechner |
| GET | `/push/health` | Eltern | Kommen Erinnerungen an? `{sleepMinutes, pause, devices, failing, checkError}`: Minuten bis zum Ruhezustand des Macs (0 = nie, `null` = unbekannt/kein Mac), zuletzt bemerkte Pause `{from, to, missed}` (nur seit Start des Dienstes), Geräte mit Erinnerungen; `failing` = Geräte, an die zuletzt nichts zugestellt wurde `{device, owner, since, reason}`; `checkError` = minütliche Prüfung scheitert seit `{since, message}` (beides nur im Speicher) |
| POST | `/push/test` | Eltern | Testnachricht an alle eigenen Geräte ⇒ `{sent, total}` |
| GET | `/geo?q=Ort` · `/geo/tile/:z/:x/:y` | alle | Karte im Termin (Schalter `settings.calendar.map`): Ort ⇒ `{lat, lon}` (nicht gefunden: `null`), Kartenbild (PNG). Beides holt der Server bei OpenStreetMap (Nominatim bzw. Kacheln) – höchstens 1 Ortsanfrage/s, Orte dauerhaft und Kacheln 7 Tage gespeichert, nur beim Öffnen eines Termins |
| GET | `/tts?text=…` · `/tts/status` | alle | Vorlesen für „Mein Tag“ (`server/addons/tts/tts.ts`): Ton zum Text (höchstens 600 Zeichen) als WAV (Eva über Piper in `.piper/`), mit Teilabruf (`Range`, braucht Safari). Fertige Sätze liegen in `data/tts-cache` (höchstens 400). Klappt keine Stimme: 503 (keine eingerichtet, beschäftigt) bzw. 502 – die App liest dann mit der Gerätestimme. `status` ⇒ `{available}` |
| GET | `/problems` | Eltern | Hinweise am Zahnrad, fertig zusammengestellt (`server/problems.ts`): Liste `{id, action, title, detail, provider?, memberId?}` aus Kalender-Links und Konten (nach dem gespeicherten Grund `lastErrorKind`), Erinnerungen, Ruhezustand, Feiertagen, Cookidoo (`action: features`); Sicherung nur für Admins. Schonfristen ab Abfrage – die App fragt jede Minute |
| GET | `/admin/backup` | Admin | Sicherung am zweiten Ort: `{configured, dir, lastOkAt, lastError, saveError, localError, restoredFrom}` (`saveError` = db.json ließ sich zuletzt nicht speichern; `localError` = tägliche Sicherung in `data/backups` schlug fehl; `restoredFrom` = beim Start aus dieser Sicherung geladen; eingerichtet über `BACKUP_DIR`/`BACKUP_PASSWORD` in `.env`) |
| GET | `/admin/status` | Admin | Zustand: `{localBackupAt, devices: [{id, user, role, device, lastSeenAt, app, current, installed, push}], jobs: [{key, lastOkAt}], usage: [{feature, on, lastUsed, hiddenOn, inUse}], storage: {dbBytes, parts: [{key, bytes, count}], backupsBytes, tilesBytes}}` (`installed` = als App vom Home-Bildschirm, `null` = nicht gemeldet; `jobs` = wann Hintergrundaufgaben zuletzt geklappt haben; `usage` = Bereiche, die sich nach vier Wochen ohne Benutzung ausblenden; `storage` = Größe von db.json, je Teil und der Ordner backups/tiles) (`localBackupAt` = letzte tägliche Sicherung in `data/backups`; `devices` = angemeldete Browser ohne API-Schlüssel, `app` = gemeldeter App-Stand „0.3.0+7a15a02“ aus dem Header `X-Kompass-App`, `null` = noch nicht gemeldet) |
| GET/PUT | `/settings` | alle (Display: nur `theme`) | Familien-Einstellungen; `autoHidden` (nur lesbar): von Kompass ausgeblendete Bereiche mit Tag |
| POST | `/usage` | alle | Bereich geöffnet `{feature}` (`shopping`/`school`/`contacts`/`vacation`) – zählt als benutzt; vier Wochen ohne ⇒ Kompass schaltet ihn aus |
| GET/POST/PATCH/DELETE | `/members[/:id]` | Eltern | Personen `{name, emoji, color, birthday?, relative?}` (`relative` = Verwandte, z. B. Großeltern: zählt nie als Kind, `false` entfernt); `birthday` = `YYYY-MM-DD` (nicht in der Zukunft, `""` löscht) ⇒ Geburtstage erscheinen jährlich als Termine (`origin: "birthday"`, „🎂 Name wird N“) |
| PUT | `/members/:id/leave` | Superadmin | Urlaubstage `{days?, year?, carry?}`: `days` = Anspruch je Jahr (0–100, auch halbe; `0` = nicht zählen), `carry` = Resturlaub, der im Jahr `year` dazukommt (Vorjahr, dieses oder nächstes Jahr). In `GET /members` als `leave: {days, carry: {"2027": 5}}` |
| GET/POST/PATCH/DELETE | `/calendars[/:id]` | Eltern | Kalender-Konten `{provider, account, url, memberId, memberIds}` (max. 5/Person; `memberId` = wo eingeordnet, `memberIds` = für wen die Termine sind, leer = Familie) |
| POST | `/calendars/test` · `/calendars/refresh` | Eltern / alle | Link prüfen, neu abgleichen |
| GET | `/holidays/health` | Eltern | Stand der Schulferien/Feiertage `{schoolMissing, error, fetchedAt}` (Hinweis am Zahnrad) |
| GET/PUT/DELETE | `/members/:id/photo` | alle / Eltern | Foto (JPEG/PNG/WebP, max. 2 MB, Rohdaten mit `Content-Type`) |
| POST · GET/DELETE | `/album` · `/album/:id` | Eltern · alle / Eltern | Familienfotos für den Ruhemodus (Rohdaten wie oben, max. 40); Antwort auf POST/DELETE: Einstellungen, Liste in `display.photos.ids` (nur so änderbar, nie über `PUT /settings`) |
| GET | `/sync/status` · `/sync/accounts` | alle | eingerichtete Anbieter + Weiterleitungs-Adressen · verbundene Konten (ohne Zugangsdaten) |
| GET | `/sync/oauth/:google\|microsoft/start?memberId=` | Eltern | Anmeldung beim Anbieter (Seitenwechsel, zurück auf `#/settings?sync=ok`) |
| POST | `/sync/caldav` `{memberId, email, password, serverUrl?}` | Eltern | iCloud/CalDAV verbinden |
| PATCH/DELETE · POST `…/refresh` | `/sync/accounts/:id` `{enabled:{calId:bool}, defaultCalendarId}` | Eltern | Konto verwalten |
| POST | `/sync/events` `{accountId, calendarId, writeId?, …Termin}` | Eltern | Termin im Online-Kalender anlegen (`writeId` je Formular: erneutes Senden legt nichts doppelt an) |
| PATCH · POST `/sync/events/delete` | `/sync/events` `{ref, …}` · `{ref, scope:'one'\|'series', start, allDay}` | Eltern | ändern / löschen (`ref` = Feld `remote` aus `GET /events`) |
| PUT | `/sync/events/people` `{id, memberIds, end, series?, scope?}` | alle (Wand-iPad mit Eltern-PIN) | „Für wen?“ bei einem Termin aus Konto oder Kalender-Link, nur in Kompass (`id` aus `GET /events`; gleich wie beim Konto/Link ⇒ Wahl entfernt; `series` aus `GET /events`, `scope:'series'` ⇒ für alle Termine der Serie) |
| PUT | `/events/rides` `{id, to?, from?, end}` | alle (Wand-iPad mit Eltern-PIN) | „Wer fährt, wer holt ab?“ bei einem Termin, freiwillig und nur in Kompass (`id` aus `GET /events`, bei Serien je Termin; `to` bringt, `from` holt ab – Erwachsene, keine Kinder; beide leer ⇒ Eintrag weg). `GET /events` liefert dann `ride: {to?, from?}` |
| GET | `/events/templates` | alle | Vorschläge für „Neuer Termin“ aus bisherigen Terminen: je Titel `{title, memberIds, allDay, minutes, location, count}`, häufige zuerst (höchstens 200; nichts gespeichert) |
| GET | `/events?from=ISO&to=ISO` | alle | alle Termine (max. 400 Tage – der Bereich „Vorfreude“ fragt ein Jahr ab) |
| POST/PATCH/DELETE | `/events[/:id]` | alle | eigene Termine `{title, start, end, allDay, memberIds[], repeat, repeatUntil, pauseInHolidays, vacation, countdown, schoolFree, reminders, location, notes}` (`countdown` = Vorfreude in „Mein Tag“, `schoolFree` = schulfrei, nur ganztägig, `reminders` = Erinnerung in Minuten vor Beginn, `null` = wie im Login, `[]` = keine) – Urlaub (`vacation`) über genau dieselben Tage wie ein vorhandener wird mit ihm zusammengelegt („Urlaub gemeinsam“, Antwort 200 mit `joined: true`). `writeId` (16–64 Zeichen a–z, 0–9, -) beim Anlegen von Terminen, unter `/todos` und beim Einlösen: erneutes Senden mit demselben Schlüssel legt nichts doppelt an (Antwort 200 statt 201). PATCH mit `baseUpdatedAt` (= `local.updatedAt` beim Öffnen): inzwischen woanders geändert ⇒ 409 `{error, current}` statt Überschreiben |
| POST / DELETE | `/events/:id/skip` `{date}` · `/events/:id/skip/:date` | alle | ein Vorkommen einer Serie auslassen / wiederherstellen |
| GET · PUT/DELETE | `/timetables` · `/timetables/:memberId` `{validFrom, periods:[{start,end}], cells:{"1-0":{subject, room?}}, cellsB?, abStart?, previousValidFrom?}` | alle · Eltern | Stundenplan (Tag 1–5 = Mo–Fr, Stunde ab 0). A/B-Wochen: `cellsB` = B-Woche, `abStart` = Montag einer A-Woche (Pflicht mit `cellsB`, wird auf Montag gerundet). Bis 3 Pläne pro Person, je `validFrom` (`YYYY-MM-DD` oder `null` = ohne Startdatum); PUT ersetzt den Plan mit gleichem Datum, `previousValidFrom` = beim Bearbeiten das alte Datum. DELETE `?validFrom=` löscht nur diesen Plan, ohne Angabe alle |
| GET/POST/PATCH/DELETE | `/todos[/:id]` | alle (Löschen: Eltern; Wand-iPad: nur abhaken, Anlegen/Ändern mit Eltern-PIN oder Schalter `wall.kidsCreate`) | `list`: `chores`/`todo`/`shopping`; `repeat`: `none`/`daily`/`school` (an Schultagen: Mo–Fr ohne Feiertage/Schulferien)/`weekly`/`monthly`; `{done:true}` hakt ab (Aufgabe für alle: `{done:true, by:memberId}` ⇒ Stern an dieses Kind; am Wand-iPad heute angelegte Aufgaben geben erst ab morgen Sterne). `writeId?` beim Anlegen wie bei `/events`. Einkauf: steht der Artikel schon offen auf der Liste, kommt er mit `duplicate: true` zurück (200) statt doppelt. `remind` (nur Eltern): `{time:'HH:MM'}` + je nach `repeat` `date` (einmalig), `weekday` 1–7 (wöchentlich) oder `monthDay` 1–28 (monatlich); Unpassendes ⇒ `null`. Push, solange offen. `routine` (nur Aufgaben): id aus `settings.todos.routines` (z. B. `morning`/`evening`) oder `null`; unbekannt ⇒ `null`. `memberIds` (nur To-Do-Liste): mehrere Personen, geht `memberId` vor (erste ⇒ `memberId`, weitere ⇒ `alsoIds`; unbekannte fallen weg, leer = alle). `noStar` (nur Aufgaben, nur Eltern): `true` = ohne Stern weiterführen (kein Stern, zählt nicht zum Wochenziel), `false` hebt es auf. `practise: true` (nur Aufgaben, nur Eltern): weiter mit Stern üben, der Vorschlag aus `/todos/settled` kommt frühestens in acht Wochen wieder, `false` nimmt das zurück. Aufgaben einer Routine mit Uhrzeit (`from`) zeigt die App nur von dieser Uhrzeit bis zum Beginn der nächsten Routine; wiederkehrende werden zu dieser Uhrzeit wieder offen |
| POST | `/todos/clear-done` | alle | erledigte einer Liste entfernen (`ids`: nur diese) |
| GET | `/todos/stars` | alle | Sterne für „Mein Tag“: `{memberId: {week, lastWeek, total, spendable}}` – erledigte Aufgaben seit Montag, der Vorwoche (Mo–So, fürs Wochenziel) bzw. insgesamt (für die Stufen; je Aufgabe und Tag einer); `seen` = höchste schon gefeierte Stufe (−1 = keine) |
| GET | `/todos/settled` | Eltern | Aufgaben, die schon sitzen (`shared/settled.ts`): `[{todoId, memberId, done, due}]` – in acht Wochen an `done` von `due` Tagen (wöchentlich: Wochen) geschafft; Vorschlag für „Ohne Stern“ |
| POST | `/todos/stars/:memberId/seen` `{index}` | alle | Beförderung gefeiert ⇒ auf keinem Gerät noch einmal (nur höher, nie zurück); Index ab der letzten Stufe endlos weiter („Weltraumentdecker 2“ …) |
| POST | `/todos/stars/:memberId/reset` | Eltern | Sterne eines Kindes neu bei 0: alle Sterne, Woche, Stufe und Eingelöstes |
| GET | `/rewards` | alle | `{rewards, redemptions}` – Belohnungen und Eingelöstes (offen + letzte 60 Tage) |
| POST/PATCH/DELETE | `/rewards[/:id]` | Eltern | Belohnung `{title, icon, cost}` (1–2000 Sterne, max. 30) |
| POST | `/rewards/:id/redeem` `{memberId, writeId?}` | alle | einlösen – nur wenn eingeschaltet (`todos.rewards`) und genug Sterne zum Einlösen (`spendable` bei `/todos/stars`) |
| DELETE | `/redemptions/:id` | alle | zurücknehmen (Sterne kommen zurück); Wand-iPad nur in den ersten 10 Min. und solange nicht erfüllt |
| PATCH | `/redemptions/:id` `{done}` | Eltern | erfüllt abhaken / wieder öffnen |
| GET | `/pin` | alle | `{set, left, locked}` – Eltern-PIN festgelegt? Eltern-Modus dieser Sitzung noch `left` ms (Restzeit, nicht Uhrzeit – Uhren können abweichen) oder `null`; `locked` = PIN nach Fehlversuchen noch so viele ms gesperrt (0 = frei) |
| PUT/DELETE | `/pin` `{pin}` | Eltern | Eltern-PIN fürs Wand-iPad festlegen (4–6 Ziffern, scrypt; hebt eine Sperre nach Fehlversuchen auf) / entfernen – nicht vom Wand-iPad aus |
| POST | `/pin/reset-lock` | Eltern | Sperre nach zu vielen falschen PINs aufheben (Kind hat am Wand-iPad probiert) – nicht vom Wand-iPad aus |
| POST | `/pin/unlock` `{pin}` | alle | Wand-iPad: Eltern-Modus für 2 Minuten (`{left}`) (gebremst wie der Login: 401 falsch, 429 + `retryAfter`) |
| POST | `/pin/extend` | alle | Wand-iPad: läuft der Eltern-Modus noch, wieder volle 2 Minuten (`{left}`, sonst `{left: null}` – öffnet keinen abgelaufenen); höchstens 15 Min. nach der PIN, danach PIN erneut. Die App ruft das, während Eltern in einem Fenster tippen |
| POST | `/pin/lock` | alle | Eltern-Modus sofort beenden |
| GET | `/contacts` | alle | „Lokales“ `[{kind, name, phone, note, memberIds, hours, address, icon, openHours, phoneHours, website, fullName}]` |
| POST/PATCH/DELETE | `/contacts[/:id]` | Eltern | `kind`: `emergency`/`doctor`/`school`/`other`; Nummer nur Ziffern, Leerzeichen, `+ / - ( )`; `hours` (Sprechzeiten, ≤ 300 Zeichen) und `address` (≤ 160) mehrzeilig; `icon`: `''` (automatisch) oder ein Symbol aus `CONTACT_ICONS`; `openHours`/`phoneHours`: `[]` oder 7 Tage (Mo–So) `{slots: [["08:00","12:00"]], note}` mit höchstens 2 Zeiten je Tag (`shared/contactHours.ts`); `website`: nur http(s); `fullName`: ausführlicher Name für die Details (≤ 120, leer = `name`) |
| GET | `/home/logo/:id` | alle | Bereich „Musik“ (nur, wenn eingeschaltet, sonst 404): Senderlogo (vom Kompass-Rechner einmal von der Startseite des Senders geholt, PNG/JPEG/WebP, nie SVG) |
| GET | `/home/onair/:id` | alle | „Läuft gerade“ beim Sender: `{artist, title}` (aus den Angaben im Stream, 20 s zwischengespeichert; beides `null` = keine Angabe) |
| GET | `/home/news/:id` | alle | Kurzmeldungen zu dem, was beim Nachrichtensender gesprochen wurde (nur `info`, sonst 404): `{entries, current, updated, ear}`: Protokoll der gehörten Themen (neuestes zuerst, höchstens 20), je `{topic, at, items}` mit höchstens einer Meldung `{title, text, at, source}` (rbb24, tagesschau samt Suche; ohne Links); `current` = das erste läuft noch; `updated` = letzter geglückter Abruf, `null` = keine Quelle erreichbar; `ear` = Mithören: `off` nicht eingerichtet, `start` startet, `live` hört mit (Einträge mit `heard: true`; ohne Mithören kommt nichts dazu), `pause` gestört (neuer Versuch später); nur im Speicher |
| GET | `/home/mitschrift` | admin | Mitschrift von „Kurz gemeldet“ zum Nachschärfen als Download (JSON-Zeilen, heute und gestern): je erkanntem Radiotext `{t: "sense", at, topic, text, top, lead, pick}` (die drei ähnlichsten Meldungen mit Wert, Vorsprung, gewählte Überschrift oder `null`), bei geänderten Meldungslisten `{t: "news", at, items}` (Überschrift, Kurztext, Quelle, Zeit); nur Radiotext und öffentliche Meldungen, auf dem Server in `mitschrift/` im Datenordner, 7 Tage |
| GET | `/home/plex` | alle | Plex-Musik: `{configured}` – ob Eltern einen Plex-Server verbunden haben (sonst nur Radio) |
| GET | `/home/plex/browse/:kind?sort=` | alle | Kacheln `{items}` je Reiter (`album`, `artist`; höchstens 500): `{kind, id, title, sub, cover}`; `sort=new` = Alben zuletzt hinzugefügt zuerst, sonst nach Titel |
| GET | `/home/plex/open/:kind/:id` | alle | Geöffnete Kachel `{item, albums, tracks}`: Interpret ⇒ seine Alben, Album ⇒ Titel `{id, title, artist, album, duration, cover, playable}` |
| GET | `/home/plex/search?q=` | alle | Suche ab 2 Zeichen: `{items, tracks}` (Interpreten, Alben, Titel) |
| GET | `/home/plex/cover/:key` | alle | Cover zu `cover` aus den Antworten oben (über den Plex-Server verkleinert, auf dem Kompass-Rechner in `data/plex-covers/` gespeichert; Geräte dürfen es ein Jahr behalten; unbekannter Schlüssel ⇒ 404) |
| GET | `/home/plex/stream/:id` | alle | Musik eines Titels, vom Plex-Server durchgereicht (mit `Range` für Spulen und AirPlay; nur MP3, FLAC, AAC/ALAC, WAV, AIFF) |
| GET | `/plex` | Eltern | Verbindung zum Plex-Server: `{connected, url}` – nie der Schlüssel |
| POST | `/plex/connect` `{url, token}` | Eltern | Plex verbinden: Adresse (`http(s)://host:port`) und X-Plex-Token werden erst beim Plex-Server geprüft (400 = nicht erreichbar, Schlüssel falsch oder keine Musikbibliothek), dann gespeichert (Schlüssel verschlüsselt, `server/addons/music/plex/seal.ts`); Antwort wie `GET /plex` |
| DELETE | `/plex` | Eltern | Plex trennen: Adresse und Schlüssel weg, im Player bleibt nur das Radio |
| GET | `/cookidoo` | Eltern | Einkaufsliste ⇄ Cookidoo: `{connected, email, lastSync, error, reconnect}` (`reconnect`: Anmeldung abgelaufen, Abgleich ruht bis zum neuen Verbinden) |
| GET | `/cookidoo/badge` | alle | Schild „Cookidoo-Sync“ über der Einkaufsliste: `{state}` = `off` (nicht verbunden oder Einkauf aus), `on`, `paused` (Anmeldung abgelaufen oder seit 30 Min. kein Abgleich) – ohne Konto und Fehlertext |
| POST | `/cookidoo/connect` `{email, password}` | Eltern | Mit dem Cookidoo-Konto verbinden (inoffiziell wie die Cookidoo-App, `server/addons/cookidoo/login.ts`); gespeichert werden nur die Tokens (verschlüsselt), nie das Passwort. Danach sofort ein Abgleich, Antwort wie `GET /cookidoo` (400 = Anmeldung abgelehnt) |
| POST | `/cookidoo/sync` | Eltern | Jetzt abgleichen (sonst jede Minute und 5 s nach jeder Änderung an der Einkaufsliste), Antwort wie `GET /cookidoo`; 409 = nicht verbunden |
| DELETE | `/cookidoo` | Eltern | Trennen: Tokens und Verknüpfungen weg, die Einträge bleiben in Kompass und in Cookidoo |
| GET | `/search?q=…` | alle | `{events, todos}` |
| GET | `/stream` | alle | Server-Sent Events: `hello` beim Start, `change` mit Bereich (`todos`, `events`, …), `ping` alle 25 s (Herzschlag) |
| GET/POST/PATCH/DELETE | `/users[/:id]`, POST `/users/:id/revoke` | Admin | Logins |
| GET | `/admin/export` | Admin | Datenexport als JSON (ohne Passwörter und Zugänge – keine Sicherung, Zurückspielen lehnt ihn ab) |

**Ganztägige Termine**: `start`/`end` als `YYYY-MM-DD`, Ende **exklusiv** (ein Tag: `2026-12-24` bis `2026-12-25`). Sonst ISO-Zeitstempel.
**Serien**: `repeat` = `none|daily|weekly|biweekly|monthly|yearly`, `repeatUntil` = `YYYY-MM-DD` (inklusive) oder `null`. `GET /events` liefert die einzelnen Vorkommen; das Feld `local` enthält die Serie. `pauseInHolidays: true` lässt Vorkommen in den Schulferien (eingestellte Bundesländer) weg.
**Feiertage/Schulferien** erscheinen in `GET /events` mit `origin: 'holiday'` (Quelle: openholidaysapi.org; `settings.holidays.region` = Feiertage, `settings.holidays.schoolRegions` = Schulferien, auch mehrere Länder).
**Kalender-Anbieter**: `provider` = `google|outlook|icloud|ics` (bei `ics` wird ein bekannter Link automatisch erkannt).

## Beispiel: Kurzbefehl „Auf die Einkaufsliste“

Aktion „Inhalte von URL abrufen“: `POST https://<server>/api/todos`, Header `Authorization: Bearer pk_…`, JSON `{"title": <Diktierter Text>, "list": "shopping"}`.
