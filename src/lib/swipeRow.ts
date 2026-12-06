// Wischen zum Löschen (rein): Zeile nach links ziehen; ab der Schwelle „scharf“, loslassen löscht (mit Rückgängig).
// Wie in iOS-Listen. Senkrechte Bewegung bleibt Scrollen.

/** Ab so viel Bewegung entscheidet sich, ob gewischt oder gescrollt wird */
export const SLOP_PX = 10;

/** Waagrecht wischen? (sonst scrollt die Liste) */
export const isHorizontal = (dx: number, dy: number) => Math.abs(dx) > SLOP_PX && Math.abs(dx) > Math.abs(dy) * 1.2;

/** Schwelle: ein gutes Drittel der Zeile, höchstens 140 px */
export const threshold = (width: number) => Math.min(140, width * 0.35);

/** Verschiebung der Zeile (nur nach links; nach der Schwelle gebremst) und ob Loslassen löscht */
export function swipeState(dx: number, width: number): { offset: number; armed: boolean } {
  const t = threshold(width);
  const left = Math.max(0, -dx);
  const offset = left <= t ? left : t + (left - t) * 0.35;
  return { offset: -Math.min(offset, width), armed: left >= t };
}
