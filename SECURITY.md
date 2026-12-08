# Sicherheit

Kompass speichert Familiendaten (Termine, Fotos, Passwort-Hashes, Kalender-Zugänge). Sicherheitsprobleme nehmen wir ernst.

## Lücke melden
- **Solange das Repository privat ist:** ein Issue mit dem Titel-Anfang `[Sicherheit]` anlegen – das sehen nur Personen mit Zugriff aufs Repository.
- **Sobald es öffentlich ist:** bitte **nicht** als öffentliches Issue, sondern privat über GitHub: **Security → Report a vulnerability**
  („Private vulnerability reporting“, wird beim Veröffentlichen eingeschaltet – siehe [docs/BACKLOG.md](docs/BACKLOG.md)).

Hilfreich: betroffene Version (steht unter Einstellungen, z. B. „Version 0.4.0 (abc1234)“), Schritte zum Nachstellen, mögliche Auswirkung.
Keine echten Namen, Termine, Kalender-Links oder Tokens mitschicken. Wir antworten so bald wie möglich und nennen dich auf Wunsch nach der Behebung.

## Unterstützte Version
Nur der aktuelle Stand von `main`. Aktualisieren: `npm run update` (geht bei Fehlern automatisch zur vorherigen Version zurück).

## Betrieb: Das solltest du wissen
- **Nicht offen ins Internet stellen.** Zugriff von unterwegs über Tailscale o. ä. (siehe [docs/SETUP-Linux.md](docs/SETUP-Linux.md) bzw. [docs/SETUP-macOS.md](docs/SETUP-macOS.md)).
- **`data/` und `.env` enthalten Geheimnisse** (Passwort-Hashes, Kalender-Zugänge, Schlüssel) – nie committen, nie teilen.
- **Sicherung am zweiten Ort:** `BACKUP_PASSWORD` mindestens 12 Zeichen, **im Passwort-Manager aufheben** – ohne lässt sich die Sicherung nicht öffnen, mit kann jeder sie öffnen, der an den Ordner kommt.
- **Schlüssel für Kurzbefehle/Apps** (anlegen unter Einstellungen → Erweitert → Verwaltung) verfallen nach einem Jahr ohne Benutzung; nicht mehr gebrauchte widerrufen.
- **Hinter einem Reverse-Proxy auf demselben Rechner** (z. B. `tailscale serve`): Kompass vertraut der Absender-Adresse, die der Proxy von `127.0.0.1` meldet. Andere Programme oder Nutzer auf demselben Server könnten diese Angabe fälschen – auf geteilten Servern nur Dienste betreiben, denen du traust.
- **Nur für Tests – im Betrieb nie setzen:** `KOMPASS_E2E` (erlaubt das Zurücksetzen aller Daten), `ALLOW_PRIVATE_FEEDS` (erlaubt Abrufe ins Heimnetz).
  `TRUST_PROXY=1` nur, wenn wirklich ein Reverse-Proxy davor sitzt (sonst lässt sich die Login-Bremse umgehen).
- **Was nach draußen geht** (Wetter, Feiertage, Karte, Kalender-Anbieter, Push): [README → Datenschutz](README.md#datenschutz-was-verlässt-das-haus).
  Die Karte im Termin ist standardmäßig aus.

## Schutzmaßnahmen (Kurzfassung)
- Passwörter mit scrypt; Sitzungen nur als Hash gespeichert, widerrufbar, mit Ablauf; Cookie HttpOnly/SameSite, Schutz vor Anfragen fremder Seiten.
- Rollen je Route geprüft (Admin, Eltern, Wand-Display) – ein Test prüft **jede** Route.
- Jede Eingabe wird nach fester Form geprüft (`server/validate.ts`), Unbekanntes verworfen; kaputte oder feindliche Eingaben bringen den Server nicht zum Absturz (Test an jeder Route).
- Kalender-Links: nur `https`, keine Adressen im Heimnetz (Prüfung beim Verbindungsaufbau).
- Strenge Browser-Sicherheitsregeln (CSP); fremde Inhalte (Kartenbilder) holt der Server, nicht der Browser.
- Wand-iPad: Löschen, Ändern, Anlegen und Einstellungen nur mit Eltern-PIN (verschlüsselt gespeichert, Bremse gegen Durchprobieren, Server prüft mit).
- `/api/health` verrät ohne Anmeldung nur „läuft seit“ – Version und Stand nur angemeldet.
- Abhängigkeiten: wenige, Dependabot, CI bricht bei hohen Lücken ab; GitHub Actions auf feste Versionen gepinnt.

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#sicherheit).
