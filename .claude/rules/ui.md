---
paths:
  - "src/**"
  - "public/**"
  - "index.html"
  - "DESIGN.md"
---

# Oberfläche

- Touch-first (≥ 44 px), Ziel iPad-Safari ab iPadOS 16 – Neueres nur mit Rückfallebene (`docs/PRODUKT.md`). Löschen mit „Rückgängig“ statt Rückfrage.
- Dauerbewegungen (`infinite`) laufen am Wand-iPad den ganzen Tag: nur `transform`/`opacity`, eine Animation je Element, nicht innerhalb eines SVG (Vorbild `.sky-glow`).
- Optik: Grundsätze und Ablauf in `DESIGN.md`; Design-Werte in `src/styles/theme/values.css`, Hilfsklassen `u-*` statt Inline-Styles (`src/styles/utils.css`).
- Das Wand-iPad hat 1024×768 (sichtbar 1024×748): Startseite und Wand-Ansichten dort ansehen und testen.
- Das Wand-Login gehört zu keiner Person: Was nach „meine“ filtert, muss dort alles zeigen.
- Screenshot nur bei **gewollt geänderter Optik** – iPad 1180×820 (iPhone 390×844 nur, wenn das Layout dort anders ist), dunkel nur, wenn Farben geändert. Varianten zum Auswählen: höchstens zwei, ein Bild je Variante. Gewollt geänderte Optik geht nie direkt auf `main` (Skill `/ship`).

## Plugins (wo sie Mehrwert bringen, im Bericht nennen)
- Neue oder umgebaute Ansicht: `/impeccable` für Gestaltung und Prüfung (`critique`, `audit`, `polish`; Skill-Vorrang in `CLAUDE.md`; Projekt-Skill `.claude/skills/impeccable/`, Apache-2.0, mit `LICENSE`/`NOTICE.md`; Modus „Operate“, `DESIGN.md` und `docs/PRODUKT.md` gehen vor; Design-Hook an: prüft jede geänderte UI-Datei, Regeln in `.claude/skills/impeccable/reference/hooks.md`, Schalter `/impeccable hooks on|off`).
- Farben/Schrift/Tippflächen: `/impeccable audit`.
- Nur auf Wunsch: `design:design-critique`, `design:accessibility-review`.
- `ui-ux-pro-max` (`.claude/skills/ui-ux-pro-max/`, MIT) nur als Nachschlagewerk einzelner UX-Regeln (`--domain ux`, `--stack react`), nie für Stile/Paletten.
- `design-taste-frontend` (Taste Skill 2.6, `.claude/skills/design-taste-frontend/`, MIT, Kompaktpaket ohne Hook), nur auf Wunsch, für Entwurfsideen und Kritik an neuen oder umgebauten Ansichten, Art `dashboard`. `DESIGN.md` und `docs/PRODUKT.md` gehen vor: keine neuen Schriften, Farben oder Formen daraus übernehmen, Safari 16 bleibt Maßstab. Den Skripten keine echten Namen oder Daten geben.
- Skills von Emil Kowalski (`emilkowalski/skills`, Stand 3ee2f06, MIT, unverändert, nur Text) für Bewegung und Feinschliff: `emil-design-eng` (eine Animation oder ein Bauteil), `improve-animations` (vorhandene Bewegung prüfen: `review`, `audit`, `find`, `remove`, `interrupt`, `performance`), `choreograph`, `gestures`, `mobile-native`, `break-ui` (Härtetest mit Extremdaten), `fix-layout-shift`, `animation-vocabulary`, `ui-research`. Nur auf Wunsch: `/prototype`, `/learn-taste`. Dabei gilt:
  - `DESIGN.md` und `docs/PRODUKT.md` gehen vor: kurze Bewegung ohne Federn, Werte aus `src/styles/theme/values.css`, höchstens zwei Entwürfe (auch bei `/prototype`), Tippflächen ≥ 44 px.
  - Safari 16 kennt `@starting-style` nicht: nur, wenn es ohne die Animation genauso funktioniert.
  - Nichts installieren (kein Motion, Sonner, `playwright-core`); vorhandenes Playwright nutzen. Pläne, Videos und Messungen nicht ins Repo. `break-ui` nur mit erfundenen Namen und Testdaten.
- Vor neuem HTML/CSS/Browser-JS `modern-web-guidance` fragen.
- Playwright-MCP (`browser_*`) für schnelles Ansehen in der laufenden App (`npm run dev`); dauerhafte Prüfungen bleiben e2e-Tests in `e2e/`.
