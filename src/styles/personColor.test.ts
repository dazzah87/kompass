// Personenfarbe überall: Ringe, Haken und „erledigt“ in Aufgaben/„Mein Tag“ nehmen die Farbe aus Einstellungen → Familie (--c/--cs),
// nicht das allgemeine Grün (--ok) oder ein festes Grau.
import { expect, it } from 'vitest';
import { sheet } from './sheet.ts';
/** CSS in einer Zeile (formatiert stehen Regeln über mehrere Zeilen) */
const flat = (s: string) => s.replace(/\s+/g, ' ');

const read = (f: string) => flat(sheet(f));
const rule = (css: string, sel: string) => {
  const i = css.indexOf(`${sel} {`);
  expect(i, `${sel} fehlt`).toBeGreaterThanOrEqual(0);
  return css.slice(i, css.indexOf('}', i));
};

it.each([
  ['components.css', '.card.all-done'],
  ['components.css', '.card.all-done .card-head .sub'],
  ['components.css', '.check'],
  ['components.css', '.item.done .check'],
  ['kidday.css', '.kid-card.done'],
  ['kidday.css', '.kid-tick'],
  ['kidday.css', '.kid-row.done .kid-check'],
  ['kidday.css', '.kid-goal .bar i'],
  ['kidday.css', '.kid-rank .bar i'],
  ['kidday.css', '.tpl-item.has svg'],
])('%s %s in der Personenfarbe', (file, sel) => {
  const r = rule(read(file), sel);
  expect(r).toMatch(/var\(--c[rs]\)/); // Ringfarbe oder (bei Schrift) dunkle Variante der Personenfarbe
  expect(r).not.toContain('var(--ok)');
});

it('Kleines Kindergesicht (Schule) überschreibt die Personenfarbe nicht', () => {
  expect(rule(read('kidday.css'), '.kid-face.sm')).not.toContain('--c:');
});

it('Profilring in der Kopfzeile 3 px breit (vorher 1,5 px) in der Personenfarbe', () => {
  expect(rule(read('layout.css'), '.ring-btn.plain .face')).toMatch(/outline: 3px solid var\(--cr\); outline-offset: -3px/);
});

it('Kräftiger Ring begrenzt die Sättigung (Gelb kippt sonst ins Rötliche)', () => {
  expect(read('theme.css')).toMatch(/--cs: oklch\(from var\(--c[^)]*\) 0\.52 min\(calc\(c \* 2\.6\), 0\.18\) h\)/);
});

it('Namen im farbigen Termin (Liste) in Terminschrift statt Grau', () => {
  expect(rule(read('calendar.css'), '.ag-item .hint')).toContain('var(--evtext)');
});
