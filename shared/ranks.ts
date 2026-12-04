// Stufen fürs Kind (rein): mit gesammelten Sternen „befördert“ werden – Kompass-Thema, vom Entdecker zum Weltentdecker.
import type { NonEmpty } from './arrays.ts';

export interface Rank { name: string; icon: string; from: number }

/** Sterne ab denen die Stufe gilt (aufsteigend). Erste Stufe ab 0. */
export const RANKS: NonEmpty<Rank> = [
  { name: 'Entdecker', icon: '🧭', from: 0 },
  { name: 'Wanderer', icon: '🥾', from: 10 },
  { name: 'Pfadfinder', icon: '🗺️', from: 30 },
  { name: 'Kapitän', icon: '⛵', from: 60 },
  { name: 'Gipfelstürmer', icon: '🏔️', from: 100 },
  { name: 'Weltentdecker', icon: '🌍', from: 160 },
];

export interface RankState { index: number; rank: Rank; next: Rank | null; toNext: number; progress: number }

/** Stufe zu einer Sternzahl; progress = Anteil des Wegs zur nächsten Stufe (0–1, oberste Stufe: 1) */
export function rankFor(total: number): RankState {
  const stars = Math.max(0, Math.floor(total));
  let index = 0;
  let rank: Rank = RANKS[0];
  RANKS.forEach((r, i) => { if (stars >= r.from) { index = i; rank = r; } });
  const next = RANKS[index + 1] ?? null;
  if (!next) return { index, rank, next, toNext: 0, progress: 1 };
  return { index, rank, next, toNext: next.from - stars, progress: (stars - rank.from) / (next.from - rank.from) };
}

/** Wurde mit dem Sprung von `before` auf `after` Sterne eine neue Stufe erreicht? Dann diese, sonst null.
 *  `seen` = hoechste schon gefeierte Stufe (Index): abhaken, oeffnen, wieder abhaken feiert nicht noch einmal. */
export function promotion(before: number, after: number, seen = -1): Rank | null {
  const a = rankFor(before).index;
  const b = rankFor(after);
  return b.index > a && b.index > seen ? b.rank : null;
}
