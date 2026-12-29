// Personen oben am iPad: zugeklappt steht dort nur „Alle“ – oder, solange gefiltert ist, das Gesicht der ersten gewählten
// Person. So sieht man auch zugeklappt, dass nicht alles gezeigt wird.

/** So lange nach dem letzten Tippen bleiben die Personen offen */
export const FOLD_MS = 5000;

export interface FoldFace {
  /** Person, deren Gesicht zugeklappt stehen bleibt (null = „Alle“) */
  id: string | null;
  /** weitere gewählte Personen dahinter („+1“) */
  more: number;
}

export function foldFace(ids: string[], filter: string[]): FoldFace {
  const picked = ids.filter((id) => filter.includes(id));
  return { id: picked[0] ?? null, more: Math.max(0, picked.length - 1) };
}

/** Bögen des Farbrings um „Alle“: gleich lang, mit kleiner Lücke; Anteile am Umfang (0–1) */
export function ringArcs(n: number, gap = 0.02): { from: number; len: number }[] {
  if (n < 2) return [];
  return Array.from({ length: n }, (_, i) => ({ from: i / n + gap / 2, len: 1 / n - gap }));
}
