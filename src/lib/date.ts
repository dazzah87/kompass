import { addDays, addMonths, endOfMonth, format, isSameDay, parseISO, startOfDay, startOfMonth } from 'date-fns';
import { de } from 'date-fns/locale';
import type { CalView, CalendarEvent, Member } from '../../shared/types';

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

/** Montag der Woche (Wochen beginnen immer am Montag) */
export const mondayOf = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));

export const VIEW_LABEL: Record<CalView, string> = { week: 'Woche', '2week': '2 Wochen', month: 'Monat' };

/** Startdatum des Zeitraums, in dem `anchor` liegt */
export function periodStart(view: CalView, anchor: Date): Date {
  return view === 'month' ? startOfMonth(anchor) : mondayOf(anchor);
}

export function shiftPeriod(view: CalView, anchor: Date, n: number): Date {
  if (view === 'month') return addMonths(startOfMonth(anchor), n);
  return addDays(mondayOf(anchor), (view === '2week' ? 14 : 7) * n);
}

/** Alle Tage der Ansicht; Monat = volle Wochen (Mo–So) um den Monat */
export function periodDays(view: CalView, anchor: Date): Date[] {
  const first = view === 'month' ? mondayOf(startOfMonth(anchor)) : mondayOf(anchor);
  const last = view === 'month' ? addDays(mondayOf(endOfMonth(anchor)), 6) : addDays(first, view === '2week' ? 13 : 6);
  const n = Math.round((+last - +first) / 86400_000) + 1;
  return Array.from({ length: n }, (_, i) => addDays(first, i));
}

/** Zeitraum als Text; short = fuers iPhone (passt neben die Knoepfe) */
export function periodLabel(view: CalView, anchor: Date, short = false): string {
  if (view === 'month') return fmt(anchor, short ? 'MMM yyyy' : 'LLLL yyyy');
  const d = periodDays(view, anchor);
  const f = short ? 'd.M.' : 'dd.MM.';
  return `${fmt(d[0], f)}${short ? '–' : ' – '}${fmt(d[d.length - 1], f)}`;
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
/** Beteiligte Personen eines Termins (ohne Doppelte, unbekannte weggelassen); leer = Familie */
export const eventPeople = (members: Member[], e: Pick<CalendarEvent, 'memberIds'>): Member[] =>
  [...new Set(e.memberIds)].map((id) => memberOf(members, id)).filter((m): m is Member => !!m);
/** Kuerzel aller Beteiligten, z. B. ['N', 'M']; leer = ['F'] (Familie) */
export const eventInitials = (members: Member[], e: Pick<CalendarEvent, 'memberIds'>) =>
  e.memberIds.length ? e.memberIds.map((id) => initialOf(members, id)) : ['F'];
