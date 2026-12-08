// Eltern-PIN am Wand-iPad (rein): Format, gemischtes Tastenfeld, was Kinder ohne PIN dürfen.

/** 4–6 Ziffern */
export const isPin = (v: unknown): v is string => typeof v === 'string' && /^\d{4,6}$/.test(v);
/** So lange gilt der Eltern-Modus nach richtiger PIN (danach von selbst gesperrt) */
export const ELEVATION_MS = 2 * 60_000;
/** Bloßes Tippen (ohne Speichern) hält ihn höchstens so lange nach der PIN offen – danach PIN erneut */
export const KEEPALIVE_MAX_MS = 15 * 60_000;

/** Ziffern 0–9 jedes Mal anders angeordnet – wer zuschaut, kann sich die Tipp-Bewegung nicht merken. rnd: 0 ≤ x < 1 */
export function shuffledDigits(rnd: () => number = Math.random): string[] {
  const d = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [d[i], d[j]] = [d[j]!, d[i]!];
  }
  return d;
}

/** Was darf das Wand-iPad (Kinder) ohne PIN an einer Aufgabe ändern? Nur abhaken (bei „für alle“ mit Kind). */
export const kidTodoPatch = (body: Record<string, unknown>) =>
  Object.entries(body).every(([k, v]) => v === undefined || k === 'done' || k === 'by');
