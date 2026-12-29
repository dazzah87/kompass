// Ringfarbe (--cr) muss die Lieblingsfarbe der Person erkennbar zeigen: kräftiger, aber gleicher Farbton und hell genug.
// Anlass: Ringe nutzten --cs (dunkle Schrift-Variante, Helligkeit 0,52) – Vanille wurde dadurch braun.
// Rechnet die Formel aus theme.css nach (OKLCH → sRGB wie der Browser, ausserhalb von sRGB abgeschnitten).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
/** CSS in einer Zeile (formatiert stehen Regeln über mehrere Zeilen) */
const flat = (s: string) => s.replace(/\s+/g, ' ');
import { PASTELS } from '../../shared/palette';
import { sheet } from './sheet.ts';

const css = (f: string) => flat(sheet(f));
const theme = css('theme.css');

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => {
  const x = Math.min(1, Math.max(0, c));
  return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
};
function oklch(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => toLin(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
function hex(L: number, C: number, H: number): string {
  const a = C * Math.cos((H * Math.PI) / 180),
    b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${rgb
    .map((x) =>
      Math.round(toSrgb(x) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/** Formel einer Variablen aus theme.css: oklch(from var(--c …) <L> min(calc(c * k), cap) h) – L fest, „calc(l - d)“
 *  oder „min(calc(l - d), max)“ */
function variant(name: '--cr' | '--crl' | '--cs') {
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
