// Sichere Listenzugriffe (strenge Typprüfung: ein Index kann ins Leere zeigen).

/** Feste Liste mit mindestens einem Eintrag (Farben, Stufen …): der erste ist garantiert da */
export type NonEmpty<T> = readonly [T, ...T[]];

/** Eintrag „im Kreis“ – beliebig große oder negative Zahl ergibt immer einen gültigen Eintrag */
export const cyclic = <T>(list: NonEmpty<T>, i: number): T => list[((i % list.length) + list.length) % list.length] ?? list[0];

/** Erster und letzter Eintrag; leere Liste ⇒ Ersatz für beide (z. B. „heute“ bei einer leeren Tagesliste) */
export function ends<T>(list: readonly T[], fallback: T): [T, T] {
  return [list[0] ?? fallback, list[list.length - 1] ?? fallback];
}
