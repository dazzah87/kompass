/** Streng: 'YYYY-MM-DD' UND ein echtes Datum (JavaScript macht sonst aus dem 30.02. still den 02.03.). */
export function isDateKey(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === v;
}

/** Uhrzeit 'HH:MM' (00:00–23:59) – eine Stelle für alle Prüfungen (Routinen, Stundenplan, Erinnerungen) */
export const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** 'YYYY-MM-DD' → [Jahr, Monat, Tag]; fehlende/kaputte Teile = 0 (Aufrufer prüfen Datumsschlüssel vorher mit isDateKey) */
export function dateParts(key: string): [number, number, number] {
  const [y = 0, m = 0, d = 0] = key.split('-').map(Number);
  return [y, m, d];
}

/** 'HH:MM' → [Stunde, Minute]; fehlende Teile = 0 */
export function timeParts(hhmm: string): [number, number] {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return [h, m];
}
