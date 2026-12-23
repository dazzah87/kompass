---
paths:
  - "src/**"
  - "public/**"
  - "index.html"
  - "DESIGN.md"
---

# Oberfläche

- Touch-first (≥ 44 px), Ziel iPad-Safari ab iPadOS 16 – Neueres nur mit Rückfallebene (`docs/PRODUKT.md`). Löschen mit „Rückgängig“ statt Rückfrage.
- Optik: Grundsätze und Ablauf in `DESIGN.md`; Design-Werte in `src/styles/theme.css`, Hilfsklassen `u-*` statt Inline-Styles (`src/styles/utils.css`).
- Das Wand-iPad hat 1024×768 (sichtbar 1024×748): Startseite und Wand-Ansichten dort ansehen und testen.
- Das Wand-Login gehört zu keiner Person: Was nach „meine“ filtert, muss dort alles zeigen.
- Screenshot nur bei **gewollt geänderter Optik** – iPad 1180×820 (iPhone 390×844 nur, wenn das Layout dort anders ist), dunkel nur, wenn Farben geändert. Varianten zum Auswählen: höchstens zwei, ein Bild je Variante. Gewollt geänderte Optik geht nie direkt auf `main` (Skill `/ship`).

## Plugins (wo sie Mehrwert bringen, im Bericht nennen)
- Neue oder umgebaute Ansicht: `design:design-critique` bzw. `/impeccable` (Projekt-Skill `.claude/skills/impeccable/`, Apache-2.0, mit `LICENSE`/`NOTICE.md`; Modus „Operate“, `docs/PRODUKT.md` geht vor; Design-Hook bewusst nicht eingerichtet).
- Farben/Schrift/Tippflächen: `design:accessibility-review`.
- `ui-ux-pro-max` (`.claude/skills/ui-ux-pro-max/`, MIT) nur als Nachschlagewerk einzelner UX-Regeln (`--domain ux`, `--stack react`), nie für Stile/Paletten.
- `design-taste-frontend` (Taste Skill 2.6, `.claude/skills/design-taste-frontend/`, MIT, Kompaktpaket ohne Hook) für Entwurfsideen und Kritik an neuen oder umgebauten Ansichten, Art `dashboard`. `DESIGN.md` und `docs/PRODUKT.md` gehen vor: keine neuen Schriften, Farben oder Formen daraus übernehmen, Safari 16 bleibt Maßstab. Entweder dieser Skill oder `/impeccable`, nicht beide. Den Skripten keine echten Namen oder Daten geben.
- Vor neuem HTML/CSS/Browser-JS `modern-web-guidance` fragen.
- Playwright-MCP (`browser_*`) für schnelles Ansehen in der laufenden App (`npm run dev`); dauerhafte Prüfungen bleiben e2e-Tests in `e2e/`.
