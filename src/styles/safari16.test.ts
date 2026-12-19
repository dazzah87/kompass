// Wand-iPad läuft mit iPadOS 16: CSS-Werte, die Safari 16 nicht kennt, lassen die ganze Zeile wegfallen – ohne Fehlermeldung.
// Hier stehen die, die schon einmal durchgerutscht sind (docs/PRODUKT.md: Neues nur mit Rückfallebene).
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('./', import.meta.url);
const sheets = readdirSync(dir)
  .filter((f) => f.endsWith('.css'))
  .map((f) => ({ f, css: readFileSync(new URL(f, dir), 'utf8') }));
/** Sicher ausrichten („safe center“) kann Safari erst ab 17.6 – stattdessen margin: auto am Kind */
const SAFE_ALIGN = /(?:place|align|justify)-(?:items|content|self)\s*:[^;}]*\bsafe\b/;

describe('CSS für Safari 16', () => {
  it('findet die Stilvorlagen', () => expect(sheets.length).toBeGreaterThan(5));
  it.each(sheets)('$f: keine Ausrichtung mit „safe“', ({ css }) => expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(SAFE_ALIGN));
  it('Gegenprobe: erkennt die frühere Zeile', () => expect('.modal-bg { display: grid; place-items: safe center; }').toMatch(SAFE_ALIGN));
});
