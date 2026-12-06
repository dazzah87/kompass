// Kontraste der Farb-Tokens je Thema (WCAG 2.1: Text 4,5:1). Rechnet direkt aus theme.css.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
const block = (sel: string) => css.slice(css.indexOf(sel)).split('}')[0];
const tokens = (theme: string) => {
  const out: Record<string, string> = {};
  for (const src of [block(':root {'), block(`[data-theme='${theme}']`)]) {
    for (const m of src.matchAll(/(--[\w-]+):\s*#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) out[m[1]!] = `#${m[2]!.length === 3 ? [...m[2]!].map((c) => c + c).join('') : m[2]}`;
  }
  return out;
};
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe.each(['light', 'dark', 'wood'])('Thema %s', (theme) => {
  const t = tokens(theme);
  const pairs: [string, string][] = [
    ['--muted', '--app'], ['--muted', '--soft'], ['--muted', '--soft-2'],
    ['--accent', '--app'], ['--on-accent', '--accent'],
    ['--ok', '--app'], ['--on-ok', '--ok'], ['--on-danger', '--danger'], ['--danger', '--app'],
  ];
  it.each(pairs)('%s auf %s ≥ 4,5:1', (fg, bg) => {
    expect(t[fg], `${fg} fehlt`).toBeDefined();
    expect(t[bg], `${bg} fehlt`).toBeDefined();
    expect(ratio(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
});

it('Rot nur für Heute/Jetzt: die Nadel in der Leiste ist Messing', () => {
  const layout = readFileSync(new URL('./layout.css', import.meta.url), 'utf8');
  const needles = [...layout.matchAll(/\.nav-btn\.active::after[^}]*\}/g)].map((m) => m[0]);
  expect(needles.length).toBeGreaterThan(0);
  for (const n of needles) expect(n).toContain('var(--brass)');
});
