// Farben umrechnen (rein, OKLCH ⇄ sRGB wie der Browser, außerhalb von sRGB abgeschnitten) und die kräftige Streifenfarbe einer Person.

export const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => {
  const x = Math.min(1, Math.max(0, c));
  return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
};
export function oklch(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => toLin(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
export function hex(L: number, C: number, H: number): string {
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

/** Personenfarbe für den Streifen in hellen Terminen: gleicher Farbton, dunkel genug für ≥ 3:1. Dieselbe Formel wie --crs in
 *  theme/base.css (Test: src/styles/ringColor.test.ts) – hier für Termine mit mehreren Personen, deren Farbleiste CSS nicht einzeln umrechnen kann. */
export function stripeColor(color: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const [l, c, h] = oklch(color);
  return hex(Math.min(l - 0.12, 0.585), Math.min(c * 1.8, 0.16), h);
}
