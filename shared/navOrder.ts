// Reihenfolge der Bereiche in der Leiste (Einstellungen → Funktionen, für die ganze Familie).
// Der Kalender gehört nicht dazu: er steht immer direkt unter der Startseite (abschaltbar über features.calendar).

/** Sortierbare Bereiche, in der Standard-Reihenfolge (erst Geplantes, dann Erledigen, dann Einschaltbares) */
export const NAV_FEATURES = ['school', 'chores', 'lists', 'vacation', 'contacts', 'home'] as const;
export type NavFeature = (typeof NAV_FEATURES)[number];

/** Gültige Reihenfolge aus beliebiger Eingabe: Unbekanntes und Doppeltes fällt weg, Fehlendes kommt in
 *  Standard-Reihenfolge hinten dran (neue Bereiche späterer Versionen). Keine Liste ⇒ undefined. */
export function cleanNavOrder(v: unknown): NavFeature[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const known = v.filter((k): k is NavFeature => NAV_FEATURES.includes(k as NavFeature));
  const seen = [...new Set(known)];
  return [...seen, ...NAV_FEATURES.filter((k) => !seen.includes(k))];
}

/** Einen Bereich um einen Platz nach oben (-1) oder unten (+1) schieben; am Rand bleibt alles, wie es ist */
export function moveNav(order: readonly NavFeature[], key: NavFeature, dir: -1 | 1): NavFeature[] {
  const next = [...order];
  const i = next.indexOf(key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= next.length) return next;
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}
