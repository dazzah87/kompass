/** 10 Personenfarben zur Auswahl (etwas kräftiger als Pastell). Dunkle Schrift ist auf allen gut lesbar (≥ 6,5:1, palette.test.ts). */
import { cyclic, type NonEmpty } from './arrays.ts';

export const PASTELS: NonEmpty<{ readonly name: string; readonly hex: string }> = [
  { name: 'Lavendel', hex: '#b8b1ff' },
  { name: 'Himmelblau', hex: '#94cafe' },
  { name: 'Meeresgrün', hex: '#80d6d0' },
  { name: 'Salbei', hex: '#a6dda9' },
  { name: 'Pistazie', hex: '#cde07f' },
  { name: 'Vanille', hex: '#fbd46d' },
  { name: 'Pfirsich', hex: '#febe8e' },
  { name: 'Koralle', hex: '#ffa8a4' },
  { name: 'Rosé', hex: '#fca8d1' },
  { name: 'Flieder', hex: '#deaef5' },
];

/** Frühere sanfte Pastelltöne (bis Datenversion 34) → kräftigere Farbe gleichen Namens */
export const SOFT_TO_STRONG: Readonly<Record<string, string>> = {
  '#c9c6f5': '#b8b1ff', // Lavendel
  '#b8d8f8': '#94cafe', // Himmelblau
  '#b2dfdb': '#80d6d0', // Meeresgrün
  '#c8e6c9': '#a6dda9', // Salbei
  '#e0ecb8': '#cde07f', // Pistazie
  '#fce7b2': '#fbd46d', // Vanille
  '#fdd5b8': '#febe8e', // Pfirsich
  '#f8c4c1': '#ffa8a4', // Koralle
  '#f6c6dc': '#fca8d1', // Rosé
  '#e3c8f0': '#deaef5', // Flieder
};

export const pastelName = (hex: string) => PASTELS.find((p) => p.hex === hex.toLowerCase())?.name ?? hex;

/** Erste noch nicht vergebene Farbe (sonst reihum) */
export function nextFreePastel(taken: string[]): string {
  const used = new Set(taken.map((c) => c.toLowerCase()));
  return (PASTELS.find((p) => !used.has(p.hex)) ?? cyclic(PASTELS, taken.length)).hex;
}
