import { addDays, addHours, addMinutes, parseISO } from 'date-fns';
import type { CalendarEvent, EventRepeat, LocalEvent } from '../../shared/types';
import type { EventInput } from '../api';
import { dayKey, fmt } from './date';
import { reminderFits, reminderSummary } from './reminderChoice';

/** Formular-Zustand eines Termins: lokale Datum/Zeit-Strings, so wie die iOS-Picker sie liefern. */
export interface EventForm {
  title: string;
  allDay: boolean;
  date: string;
  endDate: string;
  from: string;
  to: string;
  memberIds: string[];
  repeat: EventRepeat;
  /** '' = ohne Ende */
  repeatUntil: string;
  /** Serie faellt in den Schulferien aus */
  pauseInHolidays: boolean;
  /** Urlaub (Urlaubsansicht) */
  vacation: boolean;
  /** Vorfreude: im Countdown in „Mein Tag“ */
  countdown: boolean;
  /** Schulfrei (nur ganztägig): Stundenplan und „an Schultagen“ setzen aus */
  schoolFree: boolean;
  /** Erinnerung (nur eigene Termine): null = wie im Login eingestellt, [] = keine, sonst Minuten vor Beginn */
  reminders: number[] | null;
  location: string;
  notes: string;
}

/** Entwurf; vacation = „Urlaub eintragen“ (ganztägig, eine Woche vorbelegt bzw. bis `end`, für einen selbst – trägt der
 *  andere dieselben Tage ein, legt der Server beides zu „Urlaub gemeinsam“ zusammen) */
export type EventDraftInput = { start: Date; allDay?: boolean; memberIds?: string[]; vacation?: boolean; end?: Date };
const isEvent = (x: CalendarEvent | EventDraftInput): x is CalendarEvent => 'id' in x;

function fromLocal(
  e: Pick<LocalEvent, 'title' | 'start' | 'end' | 'allDay' | 'memberIds' | 'location' | 'notes'> & Partial<LocalEvent>,
): EventForm {
  const base = {
    title: e.title,
    memberIds: e.memberIds,
    location: e.location ?? '',
    notes: e.notes ?? '',
    repeat: e.repeat ?? 'none',
    repeatUntil: e.repeatUntil ?? '',
    pauseInHolidays: e.pauseInHolidays ?? false,
    vacation: e.vacation ?? false,
    countdown: e.countdown ?? false,
    schoolFree: e.schoolFree ?? false,
    reminders: e.reminders ?? null,
  };
  if (e.allDay) return { ...base, allDay: true, date: e.start, endDate: dayKey(addDays(parseISO(e.end), -1)), from: '09:00', to: '10:00' };
  const s = new Date(e.start);
  const en = new Date(e.end);
  return { ...base, allDay: false, date: dayKey(s), endDate: dayKey(en), from: fmt(s, 'HH:mm'), to: fmt(en, 'HH:mm') };
}

/** Formular aus Termin (bei Serien: die ganze Serie) oder Entwurf. */
export function initialForm(src: CalendarEvent | EventDraftInput, defaultMember: string | null, now = new Date()): EventForm {
  if (isEvent(src)) return fromLocal(src.local ?? src);
  if (src.vacation) {
    const date = dayKey(src.start);
    return {
      title: 'Urlaub',
      allDay: true,
      date,
      endDate: dayKey(src.end ?? addDays(src.start, 6)),
      from: '09:00',
      to: '10:00',
      memberIds: src.memberIds ?? (defaultMember ? [defaultMember] : []),
      repeat: 'none',
      repeatUntil: '',
      pauseInHolidays: false,
      vacation: true,
      countdown: false,
      schoolFree: false,
      reminders: null,
      location: '',
      notes: '',
    };
  }
  // Neuer Termin ohne Uhrzeit (z. B. "+" am Tag): naechste volle Stunde
  const s = src.start;
  const start =
    src.allDay || (s.getHours() === 0 && s.getMinutes() === 0)
      ? new Date(new Date(s).setHours(Math.min(now.getHours() + 1, 22), 0, 0, 0))
      : s;
  const end = addHours(start, 1);
  return {
    title: '',
    allDay: false,
    date: dayKey(start),
    endDate: dayKey(end),
    from: fmt(start, 'HH:mm'),
    to: fmt(end, 'HH:mm'),
    memberIds: src.memberIds ?? (defaultMember ? [defaultMember] : []),
    repeat: 'none',
    repeatUntil: '',
    pauseInHolidays: false,
    vacation: false,
    countdown: false,
    schoolFree: false,
    reminders: null,
    location: '',
    notes: '',
  };
}

/** Formular -> API-Daten. Liefert einen Fehlertext, wenn etwas nicht stimmt. */
export function formToInput(f: EventForm): EventInput | string {
  if (!f.title.trim()) return 'Bitte einen Titel eingeben';
  if (f.repeat !== 'none' && f.repeatUntil && f.repeatUntil < f.date) return '„Wiederholen bis“ muss nach dem Beginn liegen';
  const extra = {
    title: f.title.trim(),
    memberIds: f.memberIds,
    location: f.location,
    notes: f.notes,
    repeat: f.repeat,
    repeatUntil: f.repeat === 'none' ? null : f.repeatUntil || null,
    pauseInHolidays: f.repeat !== 'none' && f.pauseInHolidays,
    vacation: f.vacation,
    countdown: f.countdown,
    schoolFree: f.allDay && f.schoolFree,
    // passt die Wahl nach dem Wechsel ganztags ⇄ Uhrzeit nicht mehr, gilt wieder „wie eingestellt“
    reminders: f.reminders?.length ? (reminderFits(f.reminders, f.allDay) ? f.reminders : null) : f.reminders,
  };
  const badDay = (d: string) => Number.isNaN(parseISO(d).getTime());
  // leeres Datums-/Zeitfeld (Auswahl gelöscht): Hinweis statt Absturz beim Umrechnen
  if (badDay(f.date) || badDay(f.endDate)) return 'Bitte ein Datum angeben';
  if (f.allDay) {
    const last = f.endDate < f.date ? f.date : f.endDate;
    return { ...extra, allDay: true, start: f.date, end: dayKey(addDays(parseISO(last), 1)) };
  }
  const start = new Date(`${f.date}T${f.from}`);
  let end = new Date(`${f.endDate}T${f.to}`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 'Bitte eine Uhrzeit angeben';
  // Gleicher Tag, Ende vor Beginn (z. B. 22:00 – 01:00): gemeint ist der naechste Tag (gleiche Uhrzeit: Fehler, nicht 24 Std.)
  if (end < start && f.endDate === f.date) end = addDays(end, 1);
  if (end <= start) return 'Das Ende muss nach dem Beginn liegen';
  return { ...extra, allDay: false, start: start.toISOString(), end: end.toISOString() };
}

/** Beginn-Datum geaendert: Dauer beibehalten (Ende wandert mit). */
export function moveStartDate(f: EventForm, date: string): EventForm {
  const shift = Math.round((parseISO(date).getTime() - parseISO(f.date).getTime()) / 86400_000);
  // Feld geleert (iOS: „Löschen“) oder unfertig: Ende bleibt, sonst stünde dort „NaN-NaN-NaN“
  if (!Number.isFinite(shift)) return { ...f, date };
  return { ...f, date, endDate: dayKey(addDays(parseISO(f.endDate), shift)) };
}

/** Schnellwahl "30 Min / 1 Std / 2 Std": Ende = Beginn + Dauer. */
export function withDuration(f: EventForm, minutes: number): EventForm {
  const end = addMinutes(new Date(`${f.date}T${f.from}`), minutes);
  return { ...f, allDay: false, endDate: dayKey(end), to: fmt(end, 'HH:mm') };
}

/** Dauer in Minuten (fuer die Markierung der Schnellwahl), null bei ganztaegig/ungueltig */
export function durationMinutes(f: EventForm): number | null {
  if (f.allDay) return null;
  const m = (new Date(`${f.endDate}T${f.to}`).getTime() - new Date(`${f.date}T${f.from}`).getTime()) / 60_000;
  return Number.isFinite(m) && m > 0 ? m : null;
}

/** Beginn-Uhrzeit geaendert: Dauer beibehalten (wie in der Kalender-App am iPhone). */
export function moveStartTime(f: EventForm, from: string): EventForm {
  const mins = durationMinutes(f);
  if (!/^\d\d:\d\d$/.test(from)) return { ...f, from };
  return mins === null ? { ...f, from } : withDuration({ ...f, from }, mins);
}

/** Endet an einem anderen Tag als dem Beginn (dann wird das Ende-Datum gezeigt) */
export const isMultiDay = (f: EventForm) => f.endDate !== f.date;

/** Kurzfassung dessen, was unter „Mehr“ eingestellt ist – damit man es zugeklappt sieht */
export function moreSummary(f: EventForm, repeatLabel: (r: EventRepeat) => string, calendar?: string): string {
  return [
    f.vacation && 'Urlaub',
    f.countdown && 'Vorfreude',
    f.allDay && f.schoolFree && 'Schulfrei',
    reminderSummary(f),
    f.repeat !== 'none' && repeatLabel(f.repeat) + (f.pauseInHolidays ? ', nicht in den Ferien' : ''),
    f.location.trim(),
    f.notes.trim() && 'Notiz',
    calendar,
  ]
    .filter(Boolean)
    .join(' · ');
}
