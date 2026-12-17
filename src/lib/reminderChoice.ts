// Auswahl „Erinnerung“ im Termin-Formular (nur eigene Termine): Wert der Liste ⇄ gespeicherte Minuten.
import { ALLDAY_EVENT_LEADS, TIMED_EVENT_LEADS } from '../../shared/eventReminders';
import { leadText } from './reminderHints';

type Reminders = number[] | null;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Erlaubte Vorläufe je Art: Uhrzeit bis „1 Tag vorher“, ganztags Vorabend/Vortag */
export const reminderLeads = (allDay: boolean): readonly number[] => (allDay ? ALLDAY_EVENT_LEADS : TIMED_EVENT_LEADS);
export const reminderFits = (r: number[], allDay: boolean) => r.every((m) => reminderLeads(allDay).includes(m));

/** Einträge der Liste. Ganztags gibt es ohne eigene Wahl keine Erinnerung – dort heißt „wie eingestellt“ schlicht „Keine“. */
export function reminderOptions(allDay: boolean): { value: string; label: string }[] {
  const leads = reminderLeads(allDay).map((m) => ({ value: String(m), label: cap(leadText(m, allDay)) }));
  return allDay
    ? [{ value: '', label: 'Keine' }, ...leads]
    : [{ value: '', label: 'Wie eingestellt' }, { value: 'none', label: 'Keine' }, ...leads];
}

/** Gespeicherte Wahl ⇒ Wert der Liste (passt sie nicht zur Art, steht „wie eingestellt“) */
export function reminderValue(r: Reminders, allDay: boolean): string {
  if (!r) return '';
  if (!r.length) return allDay ? '' : 'none';
  return reminderFits(r, allDay) ? String(r[0]) : '';
}

/** Wert der Liste ⇒ zu speichern */
export const reminderFromValue = (v: string): Reminders => (v === '' ? null : v === 'none' ? [] : [Number(v)]);

/** Für die Kurzfassung unter „Mehr“: nur eine bewusste Wahl („Erinnerung 1 Tag vorher“, „Keine Erinnerung“) */
export function reminderSummary(f: { reminders: Reminders; allDay: boolean }): string {
  if (!f.reminders) return '';
  if (!f.reminders.length) return f.allDay ? '' : 'Keine Erinnerung';
  return reminderFits(f.reminders, f.allDay) ? `Erinnerung ${f.reminders.map((m) => leadText(m, f.allDay)).join(', ')}` : '';
}
