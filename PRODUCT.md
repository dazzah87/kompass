# Product

<!-- impeccable:product-schema 1 -->

Kurzfassung für Gestaltungsaufgaben (`/impeccable`). Bei Widerspruch gelten `docs/PRODUKT.md` (Produktregeln je Bereich)
und `DESIGN.md` (Optik); dort ändern, hier nur nachziehen.

## Platform

web

## Users

Gebaut für eine einzige Familie, die des Maintainers, und das auf Dauer (Entscheidung vom 29.12.2026). Andere Haushalte dürfen
den Code nutzen (MIT), bestimmen aber nicht, was gebaut wird.

- **Eltern** planen und pflegen am iPhone, am iPad und am Laptop (MacBook): Termine, Aufgaben, Listen, Urlaub, Einstellungen.
- **Kinder** haken am Wand-iPad in „Mein Tag“ selbst ab, auch ohne lesen zu können. Sie haben kein eigenes Login.
- **Alle im Vorbeigehen** schauen aufs Wand-iPad im Flur: Was ist jetzt, was kommt heute noch?

## Product Purpose

Kompass bündelt Termine, Schule, Aufgaben, Listen und Urlaub der Familie an einem Ort: als Tafel an der Wand und als App auf den Geräten der Eltern.

**Gelungen ist es, wenn ein Blick genügt** (Entscheidung vom 29.12.2026): Wer am Wand-iPad vorbeigeht, weiß ohne Tippen, was heute
wichtig ist. Im Zweifel gewinnt die schnelle Übersicht vor einer zusätzlichen Funktion.

## Positioning

Ein Familien-Dashboard, das auf dem eigenen Server läuft: ohne Abo, ohne Tracking, und Familiendaten gehen nie ungefragt nach draußen.
Vorhandene Kalender (Google, Outlook, iCloud) bleiben bestehen und werden in beide Richtungen abgeglichen.

## Operating Context

- **Wand-iPad:** im Flur, Querformat, den ganzen Tag an, 1024×768, iPadOS 16. Abends gedimmt, nachts Ruhemodus mit Uhr.
- **iPhones:** als App vom Home-Bildschirm, mit Erinnerungen.
- **iPad und MacBook der Eltern:** zum Planen. Am Laptop kommen Maus, Tastatur und ein breiteres Fenster dazu; Maßstab bleibt die
  Bedienung mit dem Finger.
- **Zugang:** eigener Linux-Server, erreichbar nur über Tailscale. Zuletzt Geladenes bleibt auch ohne Verbindung sichtbar.

## Capabilities and Constraints

- **Bereiche:** Startseite, Kalender, Schule, Aufgaben (mit „Mein Tag“), Listen, Vorfreude, Lokales, Musik. Bis auf die Startseite
  einzeln abschaltbar; die Namen stehen nur in `src/lib/areas.ts`.
- **Rechte:** Am Wand-iPad ohne Eltern-PIN nur abhaken, „Mein Tag“, Belohnungen einlösen und Musik bedienen. Anlegen, Ändern und
  Löschen erst nach der PIN (Ausnahme: Eltern erlauben Kindern das Anlegen).
- **Technik:** React-PWA, Mindestversion iPadOS/iOS 16.4. Neuere Web-Technik nur mit Rückfall: schlichter ja, kaputt nie.
- **Sprache:** Oberfläche nur auf Deutsch. Löschen mit „Rückgängig“ statt Rückfrage.
- **Datenschutz:** Neues, das Daten nach draußen schickt, ist anfangs aus und steht im README unter „Datenschutz“.
- **Phase:** bis zur Beta ein Experimentierfeld, Funktionen und Optik dürfen kommen und gehen. Danach Neubau als V0.1.

## Brand Commitments

- Name **Kompass** mit Kompass-Symbol (`public/icon.svg`). Den Namen „Daely“ nie verwenden, die Optik lehnt sich nicht daran an.
- Ton: Deutsch, per „du“ und „ihr“, kurz, ohne Fachjargon. Einstellungs-Reiter heißen mit genau einem Wort.
- Farben, Schrift, Form und bereits Verworfenes: `DESIGN.md`.

## Evidence on Hand

- Screenshots mit erfundenen Daten in `docs/img/`.
- Es gibt keine Nutzerzahlen, Kundenstimmen oder Messwerte. Nicht erfinden.
- Das Repository ist öffentlich: echte Namen und Familiendaten nie zeigen, Beispiele heißen „Nutzer 1“.

## Product Principles

1. **Übersicht vor Umfang.** Was den Blick im Vorbeigehen stört, fliegt raus oder rückt eine Ebene tiefer.
2. **Der Alltag dieser Familie entscheidet**, nicht ein gedachter Markt.
3. **Zeigen, was benutzt wird.** Leeres schrumpft, Ungenutztes blendet sich aus.
4. **Kinder motivieren, nie vergleichen.** Keine Ranglisten zwischen Geschwistern.
5. **Familiendaten bleiben zu Hause**, außer die Eltern schalten etwas bewusst ein.

## Accessibility & Inclusion

- Kontrast nach WCAG 2.1 AA in beiden Designs (geprüft in `e2e/kontrast.spec.ts`), Tippflächen mindestens 44 px.
- „Mein Tag“ geht ohne Lesen: Bilder und Vorlesen. „Bewegung reduzieren“ des Geräts gilt immer.
- Der Zoom ist bewusst gesperrt und eine größere Schrift fürs Wand-iPad gestrichen. Wichtiges muss deshalb von sich aus aus zwei Metern lesbar sein.
