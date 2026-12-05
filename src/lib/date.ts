import { addDays, addMonths, endOfMonth, format, isSameDay, parseISO, startOfDay, startOfMonth } from 'date-fns';
import { de } from 'date-fns/locale';
import type { CalView, CalendarEvent, Member } from '../../shared/types';
import { ends } from '../../shared/arrays';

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

/** Ein oder mehrere Tage? (fuer Ueberschriften: Datum nicht doppelt nennen) */
export const multiDay = (e: CalendarEvent) => (e.allDay ? !isSameDay(parseKey(e.start), addDays(parseKey(e.end), -1)) : !isSameDay(evStart(e), evEnd(e)));

export function timeRange(e: CalendarEvent): string {
  if (e.allDay) {
    const s = parseKey(e.start);
    const last = addDays(parseKey(e.end), -1);
    return isSameDay(s, last) ? 'Ganztägig' : `${fmt(s, 'd. MMM')} – ${fmt(last, 'd. MMM')}`;
  }
  const s = evStart(e);
  const en = evEnd(e);
  return isSameDay(s, en) ? `${fmt(s, 'HH:mm')} – ${fmt(en, 'HH:mm')}` : `${fmt(s, 'EEE d.M., HH:mm')} – ${fmt(en, 'EEE d.M., HH:mm')} Uhr`;
}

/** Montag der Woche (Wochen beginnen immer am Montag) */
export const mondayOf = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));

export const VIEW_LABEL: Record<CalView, string> = { day: 'Tag', week: 'Woche', '2week': '2 Wochen', month: 'Monat' };

/** Startdatum des Zeitraums, in dem `anchor` liegt */
export function periodStart(view: CalView, anchor: Date): Date {
  if (view === 'day') return startOfDay(anchor);
  return view === 'month' ? startOfMonth(anchor) : mondayOf(anchor);
}

export function shiftPeriod(view: CalView, anchor: Date, n: number): Date {
  if (view === 'month') return addMonths(startOfMonth(anchor), n);
  if (view === 'day') return addDays(startOfDay(anchor), n);
  return addDays(mondayOf(anchor), (view === '2week' ? 14 : 7) * n);
}

/** Alle Tage der Ansicht; Monat = volle Wochen (Mo–So) um den Monat */
export function periodDays(view: CalView, anchor: Date): Date[] {
  if (view === 'day') return [startOfDay(anchor)];
  const first = view === 'month' ? mondayOf(startOfMonth(anchor)) : mondayOf(anchor);
  const last = view === 'month' ? addDays(mondayOf(endOfMonth(anchor)), 6) : addDays(first, view === '2week' ? 13 : 6);
  const n = Math.round((+last - +first) / 86400_000) + 1;
  return Array.from({ length: n }, (_, i) => addDays(first, i));
}

/** Zeitraum als Text; short = fuers iPhone (passt neben die Knoepfe) */
export function periodLabel(view: CalView, anchor: Date, short = false): string {
  if (view === 'month') return fmt(anchor, short ? 'MMM yyyy' : 'LLLL yyyy');
  if (view === 'day') return fmt(anchor, short ? 'EE d.M.' : 'EEEE, d. MMMM');
  const [a, b] = ends(periodDays(view, anchor), anchor);
  const f = short ? 'd.M.' : 'd. MMM';
  return `${fmt(a, f)}${short ? '–' : ' – '}${fmt(b, f)}`;
}

/** Beschriftung in der Kopfzeile: Zeitraum, bei Tag/Woche/2 Wochen auf Wunsch mit Kalenderwoche dahinter */
export function headerLabel(view: CalView, anchor: Date, short: boolean, weekNo: boolean): string {
  const kw = weekNo && view !== 'month' && !short ? ` · KW ${fmt(periodStart(view, anchor), 'I')}` : '';
  return periodLabel(view, anchor, short) + kw;
}

export const memberOf = (members: Member[], id: string | null | undefined) => members.find((m) => m.id === id);
/** Farbe einer Person; ohne Person = Familienfarbe */
export const colorOf = (members: Member[], id: string | null | undefined) => memberOf(members, id)?.color ?? 'var(--family)';
/** Farbe eines Termins = erste beteiligte Person */
export const eventColor = (members: Member[], e: Pick<CalendarEvent, 'memberIds'>) => colorOf(members, e.memberIds[0]);
/** Beteiligte Personen eines Termins (ohne Doppelte, unbekannte weggelassen); leer = Familie */
export const eventPeople = (members: Member[], e: Pick<CalendarEvent, 'memberIds'>): Member[] =>
  [...new Set(e.memberIds)].map((id) => memberOf(members, id)).filter((m): m is Member => !!m);

/** Uhrzeit im Zeitraster fuer den sichtbaren Teil eines Tages: mehrtaegig ⇒ „ab 15:00“ / „bis 13:00“ / „ganzer Tag“
 *  statt verwirrendem „15:00 – 13:00“. dayStart/dayEnd = Grenzen des Tages (ms). */
export function segmentLabel(e: Pick<CalendarEvent, 'start' | 'end'>, dayStart: number, dayEnd: number, short = false): string {
  const s = Date.parse(e.start);
  const en = Date.parse(e.end);
  const before = s < dayStart;
  const after = en > dayEnd;
  if (before && after) return 'ganzer Tag';
  if (before) return `bis ${fmt(new Date(en), 'HH:mm')}`;
  if (after) return `ab ${fmt(new Date(s), 'HH:mm')}`;
  return short ? fmt(new Date(s), 'HH:mm') : `${fmt(new Date(s), 'HH:mm')} – ${fmt(new Date(en), 'HH:mm')}`;
}

/** Eine Ueberschneidung in Worten, z. B. „Nutzer 1: „Yoga“ (Do 17:00–18:00)“ */
export const clashLine = (c: Pick<CalendarEvent, 'title' | 'start' | 'end'>, names: string) =>
  `${names}: „${c.title}“ (${fmt(new Date(c.start), 'EEE HH:mm')}–${fmt(new Date(c.end), isSameDay(new Date(c.start), new Date(c.end)) ? 'HH:mm' : 'EEE HH:mm')})`;
