// Stufen fürs Kind (rein): mit gesammelten Sternen „befördert“ werden – Kompass-Thema, vom Entdecker zum Weltraumentdecker. Reihenfolge erzählt einen Weg: Land → Meer → Himmel.
// Ein Kind sammelt grob 2–4 Sterne am Tag: die Stufen reichen über gut ein Jahr (etwa monatlich eine), danach geht es
// endlos weiter („Weltraumentdecker 2“, „3“ …). Die Grenzen sind seit v0.1 gleich – niemand wird zurückgestuft (Namen ab Stufe 4 seit 12/2026 neu geordnet, gemerkt wird nur der Index).
import type { NonEmpty } from './arrays.ts';

export interface Rank {
  name: string;
  icon: string;
  from: number;
}

/** Sterne ab denen die Stufe gilt (aufsteigend). Erste Stufe ab 0. */
export const RANKS: NonEmpty<Rank> = [
  // an Land: losgehen, Wege und Spuren finden, klettern bis zum Gipfel
  { name: 'Entdecker', icon: '🧭', from: 0 },
  { name: 'Wanderer', icon: '🥾', from: 10 },
  { name: 'Pfadfinder', icon: '🗺️', from: 30 },
  { name: 'Spurenleser', icon: '🔍', from: 60 },
  { name: 'Bergsteiger', icon: '🧗', from: 100 },
  { name: 'Gipfelstürmer', icon: '🏔️', from: 160 },
  // auf dem Meer: segeln, ins Eis, in die Tiefe
  { name: 'Kapitän', icon: '⛵', from: 250 },
  { name: 'Polarforscher', icon: '🧊', from: 380 },
  { name: 'Tiefseetaucher', icon: '🤿', from: 550 },
  // in den Himmel: Sterne, Rakete, Weltall
  { name: 'Sternengucker', icon: '🔭', from: 780 },
  { name: 'Astronaut', icon: '🚀', from: 1080 },
  { name: 'Weltraumentdecker', icon: '🌌', from: 1500 },
];
/** Nach der letzten Stufe: alle so viele Sterne eine weitere („Weltraumentdecker 2“, „3“ …) */
export const ENDLESS_STEP = 500;
/** Höchster gültiger Stufen-Index (Schutz gegen Unsinn am Server) */
export const MAX_RANK_INDEX = 10_000;

export interface RankState {
  index: number;
  rank: Rank;
  next: Rank;
  toNext: number;
  progress: number;
}

const last = RANKS[RANKS.length - 1]!;
/** Stufe mit Index (ab der letzten: endlos weiter) */
function rankAt(index: number): Rank {
  if (index < RANKS.length) return RANKS[index]!;
  const n = index - RANKS.length + 2; // erste Wiederholung = „2“
  return { name: `${last.name} ${n}`, icon: last.icon, from: last.from + (n - 1) * ENDLESS_STEP };
}

/** Stufe zu einer Sternzahl; progress = Anteil des Wegs zur nächsten Stufe (0–1). Es gibt immer eine nächste. */
export function rankFor(total: number): RankState {
  const stars = Math.max(0, Math.floor(Number.isFinite(total) ? total : 0));
  let index = 0;
  if (stars >= last.from) index = RANKS.length - 1 + Math.floor((stars - last.from) / ENDLESS_STEP);
  else
    RANKS.forEach((r, i) => {
      if (stars >= r.from) index = i;
    });
  const rank = rankAt(index);
  const next = rankAt(index + 1);
  return { index, rank, next, toNext: next.from - stars, progress: (stars - rank.from) / (next.from - rank.from) };
}

/** Wurde mit dem Sprung von `before` auf `after` Sterne eine neue Stufe erreicht? Dann diese, sonst null.
 *  `seen` = hoechste schon gefeierte Stufe (Index): abhaken, oeffnen, wieder abhaken feiert nicht noch einmal. */
export function promotion(before: number, after: number, seen = -1): Rank | null {
  const a = rankFor(before).index;
  const b = rankFor(after);
  return b.index > a && b.index > seen ? b.rank : null;
}

export interface Station {
  rank: Rank;
  state: 'done' | 'here' | 'next';
  toGo: number;
}
/** Expeditionskarte: alle Stufen als Weg – erreichte, die aktuelle („hier“) und kommende mit „noch N Sterne“.
 *  Nach der letzten festen Stufe nur so weit, wie das Kind ist, plus eine weitere als nächstes Ziel. */
export function rankPath(total: number): Station[] {
  const s = rankFor(total);
  const stars = s.next.from - s.toNext; // bereinigte Sternzahl wie in rankFor
  const count = Math.max(RANKS.length, s.index + 2);
  return Array.from({ length: count }, (_, i) => {
    const rank = rankAt(i);
    return { rank, state: i < s.index ? 'done' : i === s.index ? 'here' : 'next', toGo: Math.max(0, rank.from - stars) };
  });
}
