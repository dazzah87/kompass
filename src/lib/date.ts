import { addDays, addMonths, endOfMonth, format, isSameDay, parseISO, startOfDay, startOfMonth } from 'date-fns';
import { de } from 'date-fns/locale';
import type { CalView, CalendarEvent, Member } from '../../shared/types';

/** 1 = Montag, 0 = Sonntag */
export type WeekStart = 0 | 1;

export const dayKey = (d: Date) => format(d, 'yyyy-MM-dd');
export const fmt = (d: Date, f: string) => format(d, f, { locale: de });
export const parseKey = (k: string) => parseISO(k); // 'YYYY-MM-DD' -> lokale Mitternacht

export const evStart = (e: CalendarEvent) => parseISO(e.start);
export const evEnd = (e: CalendarEvent) => parseISO(e.end);

export function onDay(e: CalendarEvent, day: Date): boolean {
  const ds = startOfDay(day).getTime();
  const de_ = addDays(startOfDay(day), 1).getTime();
  const s = evStart(e).getTime();
  const en = evEnd(e).getTime();
  return s < de_ && (en > ds || (en === s && s >= ds));
}

export function eventsOn(events: CalendarEvent[], day: Date): CalendarEvent[] {
  return events.filter((e) => onDay(e, day)).sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
}

export function timeRange(e: CalendarEvent): string {
  if (e.allDay) {
    const s = parseKey(e.start);
    const last = addDays(parseKey(e.end), -1);
    return isSameDay(s, last) ? 'Ganztägig' : `${fmt(s, 'd. MMM')} – ${fmt(last, 'd. MMM')}`;
  }
  const s = evStart(e);
  const en = evEnd(e);
  return isSameDay(s, en) ? `${fmt(s, 'HH:mm')} – ${fmt(en, 'HH:mm')}` : `${fmt(s, 'd.M. HH:mm')} – ${fmt(en, 'd.M. HH:mm')}`;
}

export const weekStartOf = (d: Date, ws: WeekStart = 1) => addDays(startOfDay(d), -((d.getDay() - ws + 7) % 7));

export const VIEW_DAYS: Record<Exclude<CalView, 'month'>, number> = { agenda: 14, day: 1, '3day': 3, workweek: 5, week: 7 };
export const VIEW_LABEL: Record<CalView, string> = { agenda: 'Liste', day: 'Tag', '3day': '3 Tage', workweek: 'Mo – Fr', week: 'Woche', month: 'Monat' };

/** Startdatum des Zeitraums, in dem `anchor` liegt. Mo–Fr beginnt immer am Montag. */
export function periodStart(view: CalView, anchor: Date, ws: WeekStart = 1): Date {
  if (view === 'month') return startOfMonth(anchor);
  if (view === 'workweek') return weekStartOf(anchor, 1);
  if (view === 'week') return weekStartOf(anchor, ws);
  return startOfDay(anchor);
}

export function shiftPeriod(view: CalView, anchor: Date, n: number, ws: WeekStart = 1): Date {
  if (view === 'month') return addMonths(startOfMonth(anchor), n);
  if (view === 'week' || view === 'workweek') return addDays(periodStart(view, anchor, ws), 7 * n);
  return addDays(startOfDay(anchor), VIEW_DAYS[view] * n);
}

export function periodDays(view: CalView, anchor: Date, ws: WeekStart = 1): Date[] {
  if (view === 'month') {
    const first = weekStartOf(startOfMonth(anchor), ws);
    const last = addDays(weekStartOf(endOfMonth(anchor), ws), 6);
    const n = Math.round((+last - +first) / 86400_000) + 1;
    return Array.from({ length: n }, (_, i) => addDays(first, i));
  }
  const s = periodStart(view, anchor, ws);
  return Array.from({ length: VIEW_DAYS[view] }, (_, i) => addDays(s, i));
}

export function periodLabel(view: CalView, anchor: Date, ws: WeekStart = 1): string {
  if (view === 'month') return fmt(anchor, 'LLLL yyyy');
  const d = periodDays(view, anchor, ws);
  if (d.length === 1) return fmt(d[0], 'EEE, dd.MM.');
  return `${fmt(d[0], 'dd.MM.')} – ${fmt(d[d.length - 1], 'dd.MM.')}`;
}

export const memberOf = (members: Member[], id: string | null | undefined) => members.find((m) => m.id === id);
/** Farbe einer Person; ohne Person = Familienfarbe */
export const colorOf = (members: Member[], id: string | null | undefined) => memberOf(members, id)?.color ?? 'var(--family)';
/**
 * Eindeutige Kuerzel: erster Buchstabe; bei Gleichheit erster + letzter Buchstabe/Ziffer
 * ("Mama"/"Max" -> "MA"/"MX", "Nutzer 1"/"Nutzer 2" -> "N1"/"N2").
 */
export function memberCodes(members: Member[]): Record<string, string> {
  const first = (m: Member) => m.name.trim().charAt(0).toUpperCase() || '?';
  const last = (m: Member) => (m.name.replace(/[^\p{L}\p{N}]/gu, '').slice(-1) || '').toUpperCase();
  return Object.fromEntries(members.map((m) => {
    const clash = members.some((o) => o.id !== m.id && first(o) === first(m));
    return [m.id, clash ? first(m) + last(m) : first(m)];
  }));
}
export const initialOf = (members: Member[], id: string | null | undefined) => (id ? memberCodes(members)[id] : undefined) ?? 'F';
/** Farbe eines Termins = erste beteiligte Person */
export const eventColor = (members: Member[], e: Pick<CalendarEvent, 'memberIds'>) => colorOf(members, e.memberIds[0]);
/** Kuerzel aller Beteiligten, z. B. ['N', 'M']; leer = ['F'] (Familie) */
export const eventInitials = (members: Member[], e: Pick<CalendarEvent, 'memberIds'>) =>
  e.memberIds.length ? e.memberIds.map((id) => initialOf(members, id)) : ['F'];
