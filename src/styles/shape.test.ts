// Formstil „Kreis & Kante“ (theme.css): alles zum Antippen ist Pille oder Kreis – auch Schalter, „↑ früher“ und die Kalender-Wahl im Termin.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
/** CSS in einer Zeile (formatiert stehen Regeln über mehrere Zeilen) */
const flat = (s: string) => s.replace(/\s+/g, ' ');

const dir = new URL('./', import.meta.url);
const css = readdirSync(dir)
  .filter((f) => f.endsWith('.css'))
  .map((f) => flat(readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')))
  .join('\n');
/** Rundung der ersten Regel, deren Auswahl genau so lautet */
const radius = (selector: string) => {
  const rule = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].find((m) => (m[1] ?? '').trim() === selector);
  return /border-radius:\s*([^;]+)/.exec(rule?.[2] ?? '')?.[1]?.trim();
};

describe('Formstil „Kreis & Kante“', () => {
  it.each(['.switch', '.tg-earlier button', '.targets .chip-btn', '.btn', '.seg button', '.icon-btn'])('%s ist eine Pille', (sel) => {
    expect(radius(sel)).toBe('var(--radius-pill)');
  });
  it.each(['.role', '.set-row .scope', '.bridge-tag', '.care-badge', '.ring-btn .tag'])(
    'Plakette %s ist eine Pille (wie die Rolle)',
    (sel) => {
      expect(radius(sel)).toBe('var(--radius-pill)');
    },
  );
  it.each(['.addbar input', '.field input, .field select, .field textarea'])(
    'Eingabefeld %s ist eckig wie alle Felder (nur die Suche ist rund)',
    (sel) => {
      expect(radius(sel)).toBe('var(--radius-md)');
    },
  );
});
