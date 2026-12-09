// Erinnerung je eigenem Termin (LocalEvent.reminders, Audit B8): fehlt = wie im Login eingestellt, [] = keine,
// sonst Minuten vor Beginn – ganztags vor Mitternacht des ersten Tags (wie bei Google: 360 = Vorabend 18:00).
import { zonedTime } from './zone.ts';

/** Auswahl mit Uhrzeit: bis 2 Std. wie im Login, dazu „1 Tag vorher“ */
export const TIMED_EVENT_LEADS = [0, 5, 15, 30, 60, 120, 1440] as const;
/** Auswahl ganztags: Vorabend 18:00, Vortag 09:00, zwei Tage vorher 18:00 */
export const ALLDAY_EVENT_LEADS = [360, 900, 1800] as const;
/** Längster Vorlauf – so weit voraus lädt die Prüfung die Termine */
export const MAX_EVENT_LEAD = Math.max(...TIMED_EVENT_LEADS, ...ALLDAY_EVENT_LEADS);

const allowed = (allDay: boolean): readonly number[] => (allDay ? ALLDAY_EVENT_LEADS : TIMED_EVENT_LEADS);

/** Eingabe prüfen: null = wieder „wie eingestellt“; nur erlaubte Werte für die Art des Termins, höchstens zwei.
 *  Passt nach einem Wechsel ganztags ⇄ mit Uhrzeit keiner mehr, gilt wieder „wie eingestellt“ (nicht still „keine“). */
export function parseEventReminders(v: unknown, allDay: boolean): number[] | undefined {
  if (!Array.isArray(v)) return undefined;
  if (!v.length) return [];
  const ok = [...new Set(v.filter((m): m is number => allowed(allDay).includes(m as number)))].sort((a, b) => a - b).slice(0, 2);
  return ok.length ? ok : undefined;
}

/** Welche Vorläufe für diesen Termin gelten: eigene Wahl am Termin, sonst der Vorlauf des Logins.
 *  Ganztags gibt es nur die eigene Wahl (ohne sie keine Erinnerung – wie bisher). */
export function leadsFor(e: { allDay: boolean; origin: string; local?: { reminders?: unknown } }, userLead: number): readonly number[] {
  // gespeicherten Wert erneut prüfen: eine von Hand geänderte oder zurückgespielte Datei darf die Prüfrunde nicht stoppen
  const own = e.origin === 'local' ? parseEventReminders(e.local?.reminders, e.allDay) : undefined;
  if (own) return own;
  return e.allDay ? [] : [userLead];
}

/** Beginn in ms: mit Uhrzeit der Zeitpunkt, ganztags Mitternacht des ersten Tags in der Ortszeit */
export const beginOf = (e: { start: string; allDay: boolean }, timeZone: string): number =>
  e.allDay ? zonedTime(e.start.slice(0, 10), '00:00', timeZone) : Date.parse(e.start);
