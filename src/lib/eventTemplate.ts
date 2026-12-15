// Vorschlag aus einem früheren Termin ins Formular übernehmen: Titel, Personen, Dauer, Ort. Datum und Beginn bleiben.
import { addDays, parseISO } from 'date-fns';
import type { EventTemplate } from '../../shared/templates';
import { dayKey } from './date';
import { withDuration, type EventForm } from './eventForm';

export function applyTemplate(f: EventForm, t: EventTemplate): EventForm {
  const base = { ...f, title: t.title, memberIds: t.memberIds, location: t.location || f.location };
  if (!t.allDay) return withDuration(base, t.minutes);
  const days = Math.max(1, Math.round(t.minutes / 1440));
  return { ...base, allDay: true, endDate: dayKey(addDays(parseISO(f.date), days - 1)) };
}
