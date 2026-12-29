import { addDays, addMonths, endOfMonth, isSameDay, parseISO, startOfDay, startOfMonth } from 'date-fns';
import { stripeColor } from './color';
import type { CalView, CalendarEvent, Member } from '../../shared/types';
import { ends } from '../../shared/arrays';
import { dayKey, fmt } from './fmt';

export { dayKey, fmt };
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

/** Termin mit Uhrzeit ueber mind. 24 Std. (z. B. Reise Mi 8:00 – Fr 18:00): wird wie ein Ganztags-Termin als Balken gezeigt. */
export const longTimed = (e: Pick<CalendarEvent, 'start' | 'end' | 'allDay'>) =>
  !e.allDay && Date.parse(e.end) - Date.parse(e.start) >= 86400_000;

/** Als Balken zeigen (oben bzw. ueber den Kacheln) statt im Zeitraster? */
export const asBar = (e: CalendarEvent) => e.allDay || longTimed(e);

/** Belegte Tage als Schluessel [erster, Tag nach dem letzten) – wie bei Ganztags-Terminen; endet ein Termin um 0:00, zaehlt der Tag nicht mehr. */
export function dayRange(e: CalendarEvent): [string, string] {
  if (e.allDay) return [e.start, e.end];
  const en = evEnd(e);
  return [dayKey(evStart(e)), dayKey(+startOfDay(en) === +en ? en : addDays(en, 1))];
}

/** Uhrzeit-Spalte der Tagesliste: [fett, klein darunter]; mehrtaegig mit Uhrzeit ⇒ Beginn/Ende nur am ersten/letzten Tag, dazwischen „ganztägig“. */
export function dayTime(e: CalendarEvent, day: Date): [string | null, string] {
  if (e.allDay) return [null, 'ganztägig'];
  const s = evStart(e),
    en = evEnd(e);
  if (!longTimed(e)) return [fmt(s, 'HH:mm'), fmt(en, 'HH:mm')];
  if (isSameDay(s, day)) return [fmt(s, 'HH:mm'), 'Beginn'];
  return isSameDay(en, day) && +startOfDay(en) !== +en ? [fmt(en, 'HH:mm'), 'Ende'] : [null, 'ganztägig'];
}

/** Ein oder mehrere Tage? (fuer Ueberschriften: Datum nicht doppelt nennen) */
export const multiDay = (e: CalendarEvent) =>
  e.allDay ? !isSameDay(parseKey(e.start), addDays(parseKey(e.end), -1)) : !isSameDay(evStart(e), evEnd(e));

export function timeRange(e: CalendarEvent): string {
  if (e.allDay) {
    const s = parseKey(e.start);
    const last = addDays(parseKey(e.end), -1);
    return isSameDay(s, last) ? 'Ganztägig' : `${fmt(s, 'd. MMM')} – ${fmt(last, 'd. MMM')}`;
  }
  const s = evStart(e);
  const en = evEnd(e);
  return isSameDay(s, en)
    ? `${fmt(s, 'HH:mm')} – ${fmt(en, 'HH:mm')} Uhr`
    : `${fmt(s, 'EEE d.M., HH:mm')} – ${fmt(en, 'EEE d.M., HH:mm')} Uhr`;
}

/** Montag der Woche (Wochen beginnen immer am Montag) */
export const mondayOf = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));

export const VIEW_LABEL: Record<CalView, string> = { day: 'Tag', week: 'Woche', '2week': '2 Wochen', month: 'Monat' };

/** Erster Tag der Woche bzw. 2 Wochen, in der `anchor` liegt: Montag – oder mit `from` (Gerät: „Woche ab heute“)
 *  ein Raster ab diesem Tag (heute, heute + 7, …), damit das Wand-iPad die nächsten sieben Tage zeigt */
function weekBase(view: CalView, anchor: Date, from?: Date | null): Date {
  if (!from) return mondayOf(anchor);
  const len = view === '2week' ? 14 : 7;
  const diff = Math.round((+startOfDay(anchor) - +startOfDay(from)) / 86400_000);
  return addDays(startOfDay(from), Math.floor(diff / len) * len);
}

/** Startdatum des Zeitraums, in dem `anchor` liegt */
export function periodStart(view: CalView, anchor: Date, from?: Date | null): Date {
  if (view === 'day') return startOfDay(anchor);
  return view === 'month' ? startOfMonth(anchor) : weekBase(view, anchor, from);
}

export function shiftPeriod(view: CalView, anchor: Date, n: number, from?: Date | null): Date {
  if (view === 'month') return addMonths(startOfMonth(anchor), n);
  if (view === 'day') return addDays(startOfDay(anchor), n);
  return addDays(weekBase(view, anchor, from), (view === '2week' ? 14 : 7) * n);
}

/** Alle Tage der Ansicht; Monat = volle Wochen (Mo–So) um den Monat */
export function periodDays(view: CalView, anchor: Date, from?: Date | null): Date[] {
  if (view === 'day') return [startOfDay(anchor)];
  const first = view === 'month' ? mondayOf(startOfMonth(anchor)) : weekBase(view, anchor, from);
  const last = view === 'month' ? addDays(mondayOf(endOfMonth(anchor)), 6) : addDays(first, view === '2week' ? 13 : 6);
  const n = Math.round((+last - +first) / 86400_000) + 1;
  return Array.from({ length: n }, (_, i) => addDays(first, i));
}

/** Zeitraum als Text; short = fuers iPhone (passt neben die Knoepfe) */
export function periodLabel(view: CalView, anchor: Date, short = false, from?: Date | null): string {
  if (view === 'month') return fmt(anchor, short ? 'MMM yyyy' : 'LLLL yyyy');
  if (view === 'day') return fmt(anchor, short ? 'EE d.M.' : 'EEEE, d. MMMM');
  const [a, b] = ends(periodDays(view, anchor, from), anchor);
  // iPhone/schmales iPad im selben Monat: „7.–13.12.“ statt „7.12.–13.12.“ – lässt Luft neben den Pfeilen
  if (short) return `${fmt(a, a.getMonth() === b.getMonth() ? 'd.' : 'd.M.')}–${fmt(b, 'd.M.')}`;
  return `${fmt(a, 'd. MMM')} – ${fmt(b, 'd. MMM')}`;
}

/** Beschriftung in der Kopfzeile: Zeitraum, bei Tag/Woche/2 Wochen auf Wunsch mit Kalenderwoche dahinter */
export function headerLabel(view: CalView, anchor: Date, short: boolean, weekNo: boolean, from?: Date | null): string {
  const kw = weekNo && view !== 'month' ? ` · KW ${fmt(periodStart(view, anchor, from), 'I')}` : '';
  return periodLabel(view, anchor, short, from) + kw;
}

/** iPhone hochkant: Woche/2 Wochen als Kalenderwoche („KW 51“, „KW 51–52“) – passt immer neben die Knöpfe; Tag und Monat bleiben */
export function compactLabel(view: CalView, anchor: Date, from?: Date | null): string {
  if (view !== 'week' && view !== '2week') return periodLabel(view, anchor, true, from);
  const start = periodStart(view, anchor, from);
  const kw = fmt(start, 'I');
  return view === 'week' ? `KW ${kw}` : `KW ${kw}–${fmt(addDays(start, 7), 'I')}`;
}

export const memberOf = (members: Member[], id: string | null | undefined) => members.find((m) => m.id === id);
/** Farbe einer Person; ohne Person = Familienfarbe */
/** Farbe „für alle“ (kein oder unbekannter Mitglied) */
export const FAMILY_COLOR = 'var(--family)';
export const colorOf = (members: Member[], id: string | null | undefined) => memberOf(members, id)?.color ?? FAMILY_COLOR;
/** Beteiligte Personen eines Termins (ohne Doppelte, unbekannte weggelassen); leer = Familie */
export const eventPeople = (members: Member[], e: Pick<CalendarEvent, 'memberIds'>): Member[] =>
  [...new Set(e.memberIds)].map((id) => memberOf(members, id)).filter((m): m is Member => !!m);
type Who = Pick<CalendarEvent, 'memberIds'>;
/** Farbe eines Termins: die der Person; bei mehreren (oder allen) die neutrale Familienfarbe – sonst sähe er aus wie der Termin der ersten */
export const eventColor = (members: Member[], e: Who) => {
  const who = eventPeople(members, e);
  return who.length === 1 ? who[0]!.color : FAMILY_COLOR;
};
/** Stil eines Termins: Farbe und bei mehreren Personen eine Farbleiste mit gleich großen Abschnitten je Person (utils.css, `--who`) */
export const eventVars = (members: Member[], e: Who): Record<string, string> => {
  const who = eventPeople(members, e);
  const color = { '--c': eventColor(members, e) };
  // eine Person: im hellen Design gerechnet wie bei mehreren – Safari 16 kennt die Formel im CSS (--crs) nicht und zeigte sonst eine andere Farbe
  if (who.length === 1) return { ...color, '--who-l': stripeColor(who[0]!.color) };
  if (!who.length) return color;
  const part = 100 / who.length;
  const bar = (paint: (color: string) => string) =>
    `linear-gradient(to bottom, ${who.map((m, i) => `${paint(m.color)} ${Math.round(i * part)}% ${Math.round((i + 1) * part)}%`).join(', ')})`;
  return { ...color, '--who': bar((c) => c), '--who-l': bar(stripeColor) }; // --who-l: helles Design
};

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

/** Eine Ueberschneidung in Worten, z. B. „Nutzer 1 hat da schon „Yoga“ (17:00–18:00)“. Wochentag nur, wenn der andere
 *  Termin an einem anderen Tag beginnt bzw. endet als der eigene (day = Beginn des eigenen Termins). */
export function clashLine(c: Pick<CalendarEvent, 'title' | 'start' | 'end'>, names: string[], day: Date): string {
  const s = new Date(c.start);
  const e = new Date(c.end);
  const from = fmt(s, isSameDay(s, day) ? 'HH:mm' : 'EEE HH:mm');
  const to = fmt(e, isSameDay(s, e) && isSameDay(s, day) ? 'HH:mm' : 'EEE HH:mm');
  return `${names.join(', ')} ${names.length > 1 ? 'haben' : 'hat'} da schon „${c.title}“ (${from}–${to})`;
}
