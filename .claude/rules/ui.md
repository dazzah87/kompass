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
- Screenshot nur bei **gewollt geänderter Optik** – iPad 1180×820 (iPhone 390×844 nur, wenn das Layout dort anders ist), dunkel nur, wenn Farben geändert. Varianten zum Auswählen: höchstens zwei, ein Bild je Variante. Gewollt geänderte Optik geht nie direkt auf `main` (Skill `/ship`).

## Plugins (wo sie Mehrwert bringen, im Bericht nennen)
- Neue oder umgebaute Ansicht: `design:design-critique` bzw. `/impeccable` (Projekt-Skill `.claude/skills/impeccable/`, Apache-2.0, mit `LICENSE`/`NOTICE.md`; Modus „Operate“, `docs/PRODUKT.md` geht vor; Design-Hook bewusst nicht eingerichtet).
- Farben/Schrift/Tippflächen: `design:accessibility-review`.
- `ui-ux-pro-max` (`.claude/skills/ui-ux-pro-max/`, MIT) nur als Nachschlagewerk einzelner UX-Regeln (`--domain ux`, `--stack react`), nie für Stile/Paletten.
- Vor neuem HTML/CSS/Browser-JS `modern-web-guidance` fragen.
- Playwright-MCP (`browser_*`) für schnelles Ansehen in der laufenden App (`npm run dev`); dauerhafte Prüfungen bleiben e2e-Tests in `e2e/`.
