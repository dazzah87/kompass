# Sicherheit

Kompass speichert Familiendaten (Termine, Fotos, Passwort-Hashes, Kalender-Zugänge). Sicherheitsprobleme nehmen wir ernst.

## Lücke melden
Bitte **nicht** als öffentliches Issue, sondern privat über GitHub: **Security → Report a vulnerability**
(„Private vulnerability reporting“). Hilfreich: betroffene Version/Commit, Schritte zum Nachstellen, mögliche Auswirkung.
Wir antworten so bald wie möglich und nennen dich auf Wunsch nach der Behebung.

## Unterstützte Version
Nur der aktuelle Stand von `main`.

## Betriebshinweise
- Kompass **nicht offen ins Internet** stellen; Zugriff von unterwegs über Tailscale o. ä. (siehe [docs/SETUP-macOS.md](docs/SETUP-macOS.md)).
- `data/` und `.env` enthalten Geheimnisse – nie committen oder teilen; regelmäßig sichern.
- Details zu Schutzmaßnahmen (Passwort-Hashing, Sitzungen, CSRF, SSRF, Rollen): [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#sicherheit).
