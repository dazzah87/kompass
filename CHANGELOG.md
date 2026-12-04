# Änderungen

Format angelehnt an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/). Versionen nach [SemVer](https://semver.org/lang/de/).

## Unveröffentlicht

### Neu
- Gemeinsame Termine zeigen Foto bzw. Emoji **aller** Beteiligten (statt Kürzel): Woche/2 Wochen immer, Monat ab zwei Personen (iPhone-Monat: ausgeblendet, zu schmal). Farbe bleibt die der ersten Person.

## 0.1.0 – 2026-12-04

Erste gezählte Version: Architektur-Überprüfung (Sicherheit, Betrieb, Aktualität).

### Neu
- Tägliche automatische Sicherung von `db.json` (14 Tage) und Sicherung vor jedem Datenstand-Update; defekte Datei → neueste lesbare Sicherung wird geladen.
- `GET /api/health` für Docker-HEALTHCHECK und `npm run service:status`.

### Geändert
- Node 26 LTS empfohlen (mindestens 22.18). Server läuft mit Nodes eingebautem TypeScript – `tsx` entfällt.
- `.env` wird von Node selbst gelesen (Anführungszeichen und Kommentare erlaubt).
- React & Co. nur noch Build-Werkzeuge: kleineres Server-/Docker-Image.
- CI: Node 22 und 26, `npm audit`, Docker-Image-Test; Actions auf feste Commits gepinnt.

### Sicherheit
- `.dockerignore`: Familiendaten und `.env` gelangen nie ins Docker-Image.
- Größenlimit für Anfragen (256 KB, Fotos 2 MB), auch bei gestreamten Anfragen.
- HSTS unter HTTPS, `Cross-Origin-Resource-Policy`.
- Docker-Container nur lesbar, ohne Zusatzrechte.
- Server startet nicht mit Daten einer neueren Version (kein stiller Datenverlust bei Downgrade).
