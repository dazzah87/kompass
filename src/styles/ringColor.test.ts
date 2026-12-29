// Ringfarbe (--cr) muss die Lieblingsfarbe der Person erkennbar zeigen: kräftiger, aber gleicher Farbton und hell genug.
// Anlass: Ringe nutzten --cs (dunkle Schrift-Variante, Helligkeit 0,52) – Vanille wurde dadurch braun.
// Rechnet die Formel aus theme.css nach (OKLCH → sRGB wie der Browser, ausserhalb von sRGB abgeschnitten).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
/** CSS in einer Zeile (formatiert stehen Regeln über mehrere Zeilen) */
const flat = (s: string) => s.replace(/\s+/g, ' ');
import { PASTELS } from '../../shared/palette';
import { hex, oklch, stripeColor, toLin } from '../lib/color';
import { sheet } from './sheet.ts';

const css = (f: string) => flat(sheet(f));
const theme = css('theme.css');

const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/** Formel einer Variablen aus theme.css: oklch(from var(--c …) <L> min(calc(c * k), cap) h) – L fest, „calc(l - d)“
 *  oder „min(calc(l - d), max)“ */
function variant(name: '--cr' | '--crl' | '--crs' | '--cs') {
  const m = new RegExp(
    `${name}: oklch\\(from var\\(--c[^)]*\\) (min\\(calc\\(l - ([\\d.]+)\\), ([\\d.]+)\\)|calc\\(l - ([\\d.]+)\\)|[\\d.]+) min\\(calc\\(c \\* ([\\d.]+)\\), ([\\d.]+)\\) h\\)`,
  ).exec(theme);
  expect(m, `${name}-Formel in theme.css nicht gefunden`).not.toBeNull();
  const [, lPart, dMin, lMax, d, k, cap] = m!;
  return (base: string) => {
    const [L, C, H] = oklch(base);
    const l = dMin ? Math.min(L - Number(dMin), Number(lMax)) : d ? L - Number(d) : Number(lPart);
    return hex(l, Math.min(C * Number(k), Number(cap)), H);
  };
}
const lum = (h: string) =>
  0.2126 * toLin(parseInt(h.slice(1, 3), 16) / 255) +
  0.7152 * toLin(parseInt(h.slice(3, 5), 16) / 255) +
  0.0722 * toLin(parseInt(h.slice(5, 7), 16) / 255);
const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const paper = (t: string) => new RegExp(`\\[data-theme='${t}'\\][^}]*--app: (#[0-9a-f]{6})`).exec(theme)![1]!;

describe('Ringfarbe je Lieblingsfarbe', () => {
  const ring = variant('--cr');
  it.each(PASTELS.map((p) => [p.name, p.hex]))('%s: gleicher Farbton, kräftiger, nicht dunkel/braun', (_n, base) => {
    const [L0, C0, H0] = oklch(base);
    const [L, C, H] = oklch(ring(base));
    expect(hueGap(H, H0), `Farbton ${H.toFixed(0)}° statt ${H0.toFixed(0)}°`).toBeLessThanOrEqual(10);
    expect(L, 'zu dunkel – wirkt wie eine andere Farbe').toBeGreaterThanOrEqual(0.65);
    expect(L).toBeLessThan(L0); // hebt sich von der Fläche in der Personenfarbe ab
    expect(C).toBeGreaterThanOrEqual(C0 * 1.2); // kräftiger als die Fläche (Gelb ist schon nahe am Rand von sRGB)
  });

  it('Gegenprobe: die Schrift-Variante --cs macht Vanille dunkel (braun) – darum nie für Ringe', () => {
    const vanilla = PASTELS.find((p) => p.name === 'Vanille')!.hex;
    expect(oklch(variant('--cs')(vanilla))[0]).toBeLessThan(0.6);
  });
});

it.each([
  ['layout.css', '.ring-btn.plain .face'], // Profilring Kopfzeile
  ['components.css', '.check'],
  ['components.css', '.item.done .check'],
  ['components.css', '.avatar.on'], // Haken, „Für wen?“
  ['components.css', '.card.all-done'],
  ['kidday.css', '.kid-card'],
  ['kidday.css', '.kid-card.done'],
  ['kidday.css', '.kid-rank .bar i'], // offene Karte: voller Ring
  ['kidday.css', '.kid-row'],
  ['kidday.css', '.kid-row.done'],
  ['kidday.css', '.kid-goal .bar i'],
])('%s %s: Ring/Rahmen in --cr, nicht in der dunklen --cs', (file, sel) => {
  const src = css(file);
  const r = src.slice(src.indexOf(`${sel} {`), src.indexOf('}', src.indexOf(`${sel} {`)));
  expect(r).toContain('var(--cr)');
  expect(r).not.toContain('var(--cs)');
});

it('Aufgabenring (Fortschritt) in --cr', () => {
  expect(readFileSync(new URL('../components/RingAvatar.tsx', import.meta.url), 'utf8')).toContain("stroke: 'var(--cr)'");
});

// Audit F2: offene Aufgabe = leerer Ring. Auf hellem Papier braucht er ≥ 3:1 (WCAG 1.4.11), --cr schafft nur 2,1–3,1:1
describe.each(['light'])('Ring offener Aufgaben (--crl) im Design %s', (t) => {
  const ring = variant('--crl');
  it.each(PASTELS.map((p) => [p.name, p.hex]))('%s: ≥ 3:1 auf dem Papier, gleicher Farbton', (_n, base) => {
    expect(ratio(ring(base), paper(t))).toBeGreaterThanOrEqual(3);
    expect(hueGap(oklch(ring(base))[2], oklch(base)[2])).toBeLessThanOrEqual(10);
  });
  it('Gegenprobe: mit --cr bleiben mehrere Farben unter 3:1', () => {
    expect(PASTELS.filter((p) => ratio(variant('--cr')(p.hex), paper(t)) < 3).length).toBeGreaterThan(5);
  });
});

it('Das helle Design nutzt --crl für den offenen Ring, das dunkle bleibt bei --cr', () => {
  const src = css('components.css');
  expect(src).toContain("[data-theme='light'] .item:not(.done) .check { border-color: var(--crl); }");
  expect(css('kidday.css')).toContain("[data-theme='light'] .kid-row:not(.done) .kid-check { box-shadow: inset 0 0 0 3px var(--crl); }");
});

// Kritik A10: Streifen in Personenfarbe hoben sich in hellen Terminen kaum ab (1,25–1,6:1)
describe('Personenstreifen in Terminen, helles Design (--crs)', () => {
  const tint = (c: string) => {
    const at = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
    return `#${[1, 3, 5]
      .map((i) =>
        Math.round(at(c, i) * 0.3 + at(paper('light'), i) * 0.7)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
  };
  it.each(PASTELS.map((p) => [p.name, p.hex]))('%s: ≥ 3:1 auf dem getönten Termin, gleicher Farbton, wie im CSS', (_n, base) => {
    expect(theme).toContain('--evtint: 30%');
    expect(ratio(stripeColor(base), tint(base))).toBeGreaterThanOrEqual(3);
    expect(hueGap(oklch(stripeColor(base))[2], oklch(base)[2])).toBeLessThanOrEqual(10);
    expect(stripeColor(base)).toBe(variant('--crs')(base)); // eine Person (CSS) und mehrere (eventVars) sehen gleich aus
  });
  it('Gegenprobe: die Personenfarbe selbst bleibt überall unter 2:1; Unbekanntes bleibt, wie es ist', () => {
    expect(PASTELS.every((p) => ratio(p.hex, tint(p.hex)) < 2)).toBe(true);
    expect(stripeColor('var(--family)')).toBe('var(--family)');
  });
});
