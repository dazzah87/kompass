import { addDays, addHours, format, parseISO } from 'date-fns';
import type { CalendarEvent } from '../../shared/types';
import type { EventInput } from '../api';
import { dayKey } from './date';

/** Formular-Zustand eines Termins: lokale Datum/Zeit-Strings, so wie die iOS-Picker sie liefern. */
export interface EventForm {
  title: string;
  allDay: boolean;
  date: string;
  endDate: string;
  from: string;
  to: string;
  memberId: string | null;
  location: string;
  notes: string;
}

export type EventDraftInput = { start: Date; allDay?: boolean; memberId?: string | null };
const isEvent = (x: CalendarEvent | EventDraftInput): x is CalendarEvent => 'id' in x;

/** Formular aus vorhandenem Termin oder Entwurf. Mehrtaegige Termine behalten ihr Enddatum. */
export function initialForm(src: CalendarEvent | EventDraftInput, defaultMember: string | null, now = new Date()): EventForm {
  if (isEvent(src)) {
    const base = { title: src.title, memberId: src.memberId, location: src.location ?? '', notes: src.notes ?? '' };
    if (src.allDay) return { ...base, allDay: true, date: src.start, endDate: dayKey(addDays(parseISO(src.end), -1)), from: '09:00', to: '10:00' };
    const s = new Date(src.start);
    const e = new Date(src.end);
    return { ...base, allDay: false, date: dayKey(s), endDate: dayKey(e), from: format(s, 'HH:mm'), to: format(e, 'HH:mm') };
  }
  // Neuer Termin ohne Uhrzeit (z. B. "+" am Tag): naechste volle Stunde
  const s = src.start;
  const start = src.allDay || (s.getHours() === 0 && s.getMinutes() === 0) ? new Date(new Date(s).setHours(Math.min(now.getHours() + 1, 22), 0, 0, 0)) : s;
  const end = addHours(start, 1);
  return {
    title: '', allDay: false, date: dayKey(start), endDate: dayKey(end), from: format(start, 'HH:mm'), to: format(end, 'HH:mm'),
    memberId: src.memberId ?? defaultMember, location: '', notes: '',
  };
}

/** Formular -> API-Daten. Liefert einen Fehlertext, wenn etwas nicht stimmt. */
export function formToInput(f: EventForm): EventInput | string {
  if (!f.title.trim()) return 'Bitte einen Titel eingeben';
  const extra = { title: f.title.trim(), memberId: f.memberId, location: f.location, notes: f.notes };
  if (f.allDay) {
    const last = f.endDate < f.date ? f.date : f.endDate;
    return { ...extra, allDay: true, start: f.date, end: dayKey(addDays(parseISO(last), 1)) };
  }
  const start = new Date(`${f.date}T${f.from}`);
  let end = new Date(`${f.endDate}T${f.to}`);
  // Gleicher Tag, Ende vor Beginn (z. B. 22:00 – 01:00): gemeint ist der naechste Tag
  if (end <= start && f.endDate === f.date) end = addDays(end, 1);
  if (end <= start) return 'Das Ende muss nach dem Beginn liegen';
  return { ...extra, allDay: false, start: start.toISOString(), end: end.toISOString() };
}

/** Beginn-Datum geaendert: Dauer beibehalten (Ende wandert mit). */
export function moveStartDate(f: EventForm, date: string): EventForm {
  const shift = Math.round((parseISO(date).getTime() - parseISO(f.date).getTime()) / 86400_000);
  return { ...f, date, endDate: dayKey(addDays(parseISO(f.endDate), shift)) };
}
