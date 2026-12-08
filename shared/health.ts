// Ausfälle sichtbar machen (rein): Erinnerungen kommen nicht an, die Prüfung scheitert, Schulferien fehlen –
// als Hinweise oben in den Einstellungen (Punkt am Zahnrad), nur für Eltern.
import { plain, type Problem } from './problems.ts';
import type { ReminderHealth } from './sleep.ts';

/** Erst nach so langer Störung melden (eine einzelne gescheiterte Minute holt die nächste nach) */
export const CHECK_GRACE_MS = 5 * 60_000;
/** Ferien so lange nicht aktualisiert (bei Fehler) ⇒ Hinweis; gültig bleiben sie trotzdem */
export const HOLIDAY_STALE_MS = 7 * 86_400_000;

/** Stand der Feiertage und Schulferien (server/holidays.ts) */
export interface HolidayHealth {
  /** Schulferien sind eingeschaltet, aber für mindestens ein gewähltes Land liegen keine Daten vor */
  schoolMissing: boolean;
  /** Letzter Abruf scheiterte (null = klappte oder noch nicht versucht) */
  error: string | null;
  fetchedAt: string | null;
}

const when = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleString('de-DE', { timeZone, weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Erinnerungen: Prüfung scheitert länger als 5 Min., oder Geräte bekommen nichts zugestellt */
export function deliveryProblems(h: ReminderHealth | undefined, now = Date.now(), timeZone = 'Europe/Berlin'): Problem[] {
  if (!h) return [];
  const out: Problem[] = [];
  if (h.checkError && now - Date.parse(h.checkError.since) >= CHECK_GRACE_MS) {
    out.push({ id: 'check', action: 'info', title: 'Erinnerungen werden gerade nicht geprüft',
      detail: `Seit ${when(h.checkError.since, timeZone)} fallen fällige Erinnerungen aus. Ursache: ${plain(h.checkError.message)}` });
  }
  for (const f of h.failing ?? []) {
    out.push({ id: `push:${f.owner}:${f.device}:${f.since}`, action: 'info', title: `Erinnerungen kommen auf „${f.device}“ (${f.owner}) nicht an`,
      detail: `Seit ${when(f.since, timeZone)}: ${/^Push-Dienst/.test(f.reason) ? f.reason : plain(f.reason)}. Am Gerät unter Einstellungen → Konto die Erinnerungen aus- und wieder einschalten.` });
  }
  return out;
}

/** Schulferien fehlen (dann erscheinen Aufgaben „an Schultagen“ auch in den Ferien) oder sind lange nicht aktualisiert */
export function holidayProblem(h: HolidayHealth | undefined, now = Date.now()): Problem | null {
  if (!h) return null;
  if (h.schoolMissing) {
    return { id: 'holidays', action: 'look', title: 'Schulferien fehlen',
      detail: `Kompass konnte die Ferien nicht laden${h.error ? ` (${plain(h.error)})` : ''}. Bis dahin erscheinen Aufgaben „an Schultagen“ auch in den Ferien.` };
  }
  if (h.error && h.fetchedAt && now - Date.parse(h.fetchedAt) >= HOLIDAY_STALE_MS) {
    return { id: 'holidays', action: 'look', title: 'Ferien und Feiertage seit Tagen nicht aktualisiert',
      detail: `Kompass nutzt den letzten Stand. Ursache: ${plain(h.error)}` };
  }
  return null;
}
