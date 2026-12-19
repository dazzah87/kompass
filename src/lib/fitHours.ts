// Zeitraster (Tag/Woche) nach den Terminen: statt fester Spanne (z. B. 6–22 Uhr) nur die Stunden zeigen,
// in denen etwas liegt – mindestens die Kernzeit, damit leere Tage nicht auf zwei Stunden schrumpfen.

/** Kernzeit, die immer sichtbar bleibt (Stunden) */
export const CORE_HOURS: readonly [number, number] = [8, 18];

/** Sichtbare Stunden [von, bis) für die Termine `spans` ([Beginn, Ende] in Stunden, z. B. 9.5 = 9:30).
 *  `nowHour` (nur wenn heute gezeigt wird) bleibt mit der Jetzt-Linie im Bild. */
export function fitHours(
  spans: readonly (readonly [number, number])[],
  nowHour: number | null = null,
  core = CORE_HOURS,
): [number, number] {
  let lo = core[0],
    hi = core[1];
  for (const [s, e] of spans) {
    lo = Math.min(lo, s);
    hi = Math.max(hi, e);
  }
  if (nowHour !== null) {
    lo = Math.min(lo, nowHour);
    hi = Math.max(hi, nowHour + 0.5);
  }
  return [Math.max(0, Math.floor(lo)), Math.min(24, Math.ceil(hi))];
}

/** Stundenhöhe: mindestens `minPx`, sonst so groß, dass die Stunden die verfügbare Höhe ganz füllen (kein Scrollen) */
export const fillHourPx = (hours: number, availPx: number, minPx: number) =>
  hours > 0 && availPx > 0 ? Math.max(minPx, Math.floor(availPx / hours)) : minPx;
