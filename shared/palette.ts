/** 10 Pastelltoene zur Auswahl. Dunkle Schrift ist auf allen gut lesbar. */
import { cyclic, type NonEmpty } from './arrays.ts';

export const PASTELS: NonEmpty<{ readonly name: string; readonly hex: string }> = [
  { name: 'Lavendel', hex: '#c9c6f5' },
  { name: 'Himmelblau', hex: '#b8d8f8' },
  { name: 'Meeresgrün', hex: '#b2dfdb' },
  { name: 'Salbei', hex: '#c8e6c9' },
  { name: 'Pistazie', hex: '#e0ecb8' },
  { name: 'Vanille', hex: '#fce7b2' },
  { name: 'Pfirsich', hex: '#fdd5b8' },
  { name: 'Koralle', hex: '#f8c4c1' },
  { name: 'Rosé', hex: '#f6c6dc' },
  { name: 'Flieder', hex: '#e3c8f0' },
];

export const pastelName = (hex: string) => PASTELS.find((p) => p.hex === hex.toLowerCase())?.name ?? hex;

/** Erste noch nicht vergebene Farbe (sonst reihum) */
export function nextFreePastel(taken: string[]): string {
  const used = new Set(taken.map((c) => c.toLowerCase()));
  return (PASTELS.find((p) => !used.has(p.hex)) ?? cyclic(PASTELS, taken.length)).hex;
}
