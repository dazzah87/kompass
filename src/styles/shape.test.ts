// Formstil „Fläche & Kreis“ (theme.css): alles zum Antippen ist Pille oder Kreis – auch Schalter, „↑ früher“ und die Kalender-Wahl im Termin.
import { describe, expect, it } from 'vitest';
import { SHEETS, sheet } from './sheet.ts';
/** CSS in einer Zeile (formatiert stehen Regeln über mehrere Zeilen) */
const flat = (s: string) => s.replace(/\s+/g, ' ');
const css = SHEETS.map((f) => flat(sheet(f).replace(/\/\*[\s\S]*?\*\//g, ''))).join('\n');
/** Rundung der ersten Regel, deren Auswahl genau so lautet */
const radius = (selector: string) => {
  const rule = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].find((m) => (m[1] ?? '').trim() === selector);
  return /border-radius:\s*([^;]+)/.exec(rule?.[2] ?? '')?.[1]?.trim();
};

describe('Formstil „Fläche & Kreis“', () => {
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
    'Eingabefeld %s hat die Rundung aller Felder (nur die Suche ist rund)',
    (sel) => {
      expect(radius(sel)).toBe('var(--radius-md)');
    },
  );
});
