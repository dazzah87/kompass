// Startseite (rein): Termine des Tages nach Uhrzeit gebündelt, Kurzfassungen für die Kacheln der übrigen Bereiche.
import type { CalendarEvent, Timetable, Todo } from '../../shared/types';
import { holidaysOn } from '../../shared/holidays';
import { schoolFreeOn } from '../../shared/schoolFree';
import { showsToday } from '../../shared/kidday';
import { cellKey, cellsFor, planFor } from '../../shared/timetable';
import { addDays, startOfDay } from 'date-fns';
import { allDayOn } from './allday';
import { asBar, fmt } from './date';
import { nowAndNext, soonText } from './nowNext';

type Ev = Pick<CalendarEvent, 'start' | 'end' | 'allDay'>;

/** Eine Zeile der Termin-Kachel: „Jetzt“ oder eine Uhrzeit, darunter alles, was zu dieser Zeit beginnt.
 *  Gleichzeitige Termine stehen so unter einer Uhrzeit untereinander statt verstreut. */
export interface TimeGroup<T> {
  label: string;
  now: boolean;
  events: T[];
}

/** Laufendes als „Jetzt“, danach der Rest des Tages, gebündelt nach Beginn. Höchstens `max` Termine – eine Uhrzeit wird aber
 *  nie geteilt: Gleichzeitiges steht ganz da oder gar nicht (sonst sähe es aus, als wäre um 18:30 nur ein Termin). */
export function timeGroups<T extends Ev>(events: T[], now: Date, max = 6): { groups: TimeGroup<T>[]; more: number } {
  const { running, next } = nowAndNext(events, now, 99);
  const all: TimeGroup<T>[] = [];
  for (const e of [...running, ...next]) {
    const isNow = running.includes(e);
    const label = isNow ? 'Jetzt' : fmt(new Date(e.start), 'HH:mm');
    const last = all.at(-1);
    if (last && last.label === label) last.events.push(e);
    else all.push({ label, now: isNow, events: [e] });
  }
  const groups: TimeGroup<T>[] = [];
  let shown = 0;
  for (const g of all) {
    if (groups.length > 0 && shown + g.events.length > max) break;
    groups.push(g);
    shown += g.events.length;
  }
  return { groups, more: running.length + next.length - shown };
}

/** Abends, wenn heute nichts mehr ansteht: was morgen zuerst kommt, nach Uhrzeit gebündelt wie „Heute“ – der Schultag und dazu
 *  der erste richtige Termin (sonst stünde an jedem Schultag nur „Schule“ da) */
export function firstTomorrow<S extends Ev>(events: CalendarEvent[], school: S[], now: Date): TimeGroup<CalendarEvent | S>[] {
  const own = dayRows(events, addDays(now, 1)).filter((r) => !asBar(r.e));
  const rows: { label: string; e: CalendarEvent | S }[] = [
    ...school.map((e) => ({ label: fmt(new Date(e.start), 'HH:mm'), e })),
    ...own.filter((r) => r.e.start === own[0]!.e.start),
  ];
  const labels = [...new Set(rows.map((r) => r.label))].sort();
  return labels.map((label) => ({ label, now: false, events: rows.filter((r) => r.label === label).map((r) => r.e) }));
}

/** Beginnt es innerhalb der nächsten Stunde? Dann ist der Hinweis „in 40 Min“ rot, sonst Petrol (Startseite, überall gleich) */
export function isSoon(start: string, now: Date): boolean {
  const wait = Date.parse(start) - now.getTime();
  return wait > 0 && wait <= 3_600_000;
}

/** Wie lange bis zum nächsten Termin: bis drei Stunden minutengenau, danach in halben Stunden – wie in der Tagesansicht, nie aufgerundet */
export function startsIn(start: string, now: Date): string {
  return soonText({ start, end: start, allDay: false }, now).replace(/Min\.$/, 'Min');
}

/** Eine Zeile der kurzen Tagesliste („Morgen“): „ganztägig“ oder die Uhrzeit des Beginns */
export interface DayRow {
  label: string;
  e: CalendarEvent;
}

/** Termine eines Tages als kurze Liste: Ganztägiges zuerst, dann was an diesem Tag beginnt, nach Uhrzeit */
export function dayRows(events: CalendarEvent[], day: Date): DayRow[] {
  const from = startOfDay(day).getTime();
  const to = addDays(startOfDay(day), 1).getTime();
  const timed = events
    .filter((e) => !asBar(e) && Date.parse(e.start) >= from && Date.parse(e.start) < to)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  return [
    ...allDayOn(events, day).map((e) => ({ label: 'ganztägig', e })),
    ...timed.map((e) => ({ label: fmt(new Date(e.start), 'HH:mm'), e })),
  ];
}

/** Erster Tag nach `after` (höchstens `days` Tage weiter), an dem etwas ansteht – mit seiner ersten Zeile */
export function nextBusyDay(events: CalendarEvent[], after: Date, days = 7): { day: Date; first: DayRow } | null {
  for (let i = 1; i <= days; i++) {
    const day = addDays(startOfDay(after), i);
    const first = dayRows(events, day)[0];
    if (first) return { day, first };
  }
  return null;
}

/** Kachel „Urlaub“: aus den Vorfreude-Zählern („Mein Tag“) nur Urlaub und Schulferien – keine Geburtstage und Feste */
export const awayOnly = <T extends { icon: string }>(list: T[]) => list.filter((c) => c.icon !== '🎂' && c.icon !== '🎉');

/** Offene Einträge einer Liste: Anzahl und die ersten Titel */
export function openOf(todos: Todo[], list: Todo['list'], first = 3): { count: number; titles: string[] } {
  const open = todos.filter((t) => t.list === list && !t.done);
  return { count: open.length, titles: open.slice(0, first).map((t) => t.title) };
}

type Chore = Pick<Todo, 'list' | 'memberId' | 'repeat' | 'remind' | 'done' | 'doneAt' | 'routine'>;

/** Was heute noch zu tun ist (wie „Mein Tag“, für alle Personen).
 *  schoolDay: ist heute für diese Person Schule? due: Routine gerade in ihrem Zeitfenster (`routineDue`) – sonst zählte morgens
 *  schon die Abendroutine. family: Spalte „Alle“ an – sonst stehen Aufgaben ohne Person nirgends. */
export function openToday<T extends Chore>(
  todos: T[],
  today: string,
  o: { schoolDay: (memberId: string | null) => boolean; due: (t: T) => boolean; family: boolean },
): T[] {
  return todos.filter(
    (t) =>
      t.list === 'chores' &&
      !t.done &&
      (o.family || t.memberId !== null) &&
      o.due(t) &&
      showsToday(t, today, null, o.schoolDay(t.memberId)),
  );
}

/** Offene Aufgaben je Person (ohne Person = „alle“, Schlüssel ''), in der Reihenfolge der Personen */
export function openByPerson(todos: Todo[], memberIds: string[]): { id: string; open: number }[] {
  const open = todos.filter((t) => t.list === 'chores' && !t.done);
  const count = (id: string) => open.filter((t) => (t.memberId ?? '') === id || t.alsoIds?.includes(id)).length;
  return [...memberIds, ''].map((id) => ({ id, open: count(id) })).filter((p) => p.open > 0);
}

/** Schultag eines Plans: Anzahl Stunden, erstes Fach und Schulschluss; null = kein Unterricht */
export function schoolDay(plan: Pick<Timetable, 'periods' | 'cells' | 'cellsB' | 'abStart'>, day: string, weekday: number) {
  if (weekday < 1 || weekday > 5) return null;
  const cells = cellsFor(plan, day);
  const lessons = plan.periods.map((p, i) => ({ p, c: cells[cellKey(weekday, i)] })).filter((x) => x.c);
  if (!lessons.length) return null;
  return { count: lessons.length, first: lessons[0]!.c!.subject, from: lessons[0]!.p.start, until: lessons.at(-1)!.p.end };
}

/** Schultag als Zeile in „Heute“: von der ersten bis zur letzten Stunde, mit dem Kind als Person */
export interface SchoolRow extends Ev {
  id: string;
  school: true;
  memberIds: string[];
  count: number;
}
export function schoolRow(d: { count: number; from: string; until: string }, day: Date, memberId: string): SchoolRow {
  const at = (hm: string) => {
    const [h = 0, m = 0] = hm.split(':').map(Number);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).toISOString();
  };
  return {
    id: `school-${memberId}`,
    school: true,
    memberIds: [memberId],
    count: d.count,
    start: at(d.from),
    end: at(d.until),
    allDay: false,
  };
}

/** Alle Schultage von heute als Zeilen für „Heute“ – nicht an Feiertagen, in Ferien oder an eigenen „Schulfrei“-Tagen
 *  (wie der Stundenplan selbst) */
export function schoolRows(plans: Timetable[], events: CalendarEvent[], now: Date, day: string): SchoolRow[] {
  if (holidaysOn(events, day).length) return [];
  return [...new Set(plans.map((p) => p.memberId))].flatMap((id) => {
    const plan = planFor(plans, id, day);
    const d = plan && !schoolFreeOn(events, day, id).length && schoolDay(plan, day, now.getDay());
    return d ? [schoolRow(d, now, id)] : [];
  });
}

/** Kurzfassung „Schule“ für ein Kind: „bis 12:30“, nach der letzten Stunde der nächste Tag („morgen ab 08:00“ bzw. „morgen frei“),
 *  ohne Schule heute „frei“ */
export function schoolShort(row: SchoolRow | undefined, tomorrow: SchoolRow | undefined, now: Date): string {
  if (!row) return 'frei';
  if (Date.parse(row.end) > +now) return `bis ${fmt(new Date(row.end), 'HH:mm')}`;
  return tomorrow ? `morgen ab ${fmt(new Date(tomorrow.start), 'HH:mm')}` : 'morgen frei';
}

/** Kinder mit gleicher Kurzfassung stehen zusammen („🦊🐼 morgen ab 08:00“). Unterscheiden sie sich, fällt weg, was sich wiederholt
 *  („🦊 morgen 08:00  🐼 08:50“) – zwei volle Texte passen am Wand-iPad nicht in die Zeile */
export function schoolGroups(rows: { id: string; short: string }[]): { ids: string[]; text: string }[] {
  const texts = [...new Set(rows.map((r) => r.short))];
  return texts.map((short, i) => {
    const again = /^morgen ab /.test(texts[i - 1] ?? '');
    return {
      ids: rows.filter((r) => r.short === short).map((r) => r.id),
      text: texts.length > 1 ? short.replace(/^morgen ab /, again ? '' : 'morgen ') : short,
    };
  });
}

/** „und 1 weiterer“ / „und 3 weitere“ (Termine) */
export const moreText = (n: number) => `und ${n} ${n === 1 ? 'weiterer' : 'weitere'}`;

/** Raster der Startseite: Zeilen sind `unit` px hoch, eine Kachel belegt so viele, wie sie samt Abstand braucht.
 *  Mit „dense“ rücken spätere Kacheln in Lücken weiter oben – auch links unter „Heute“, wenn dort Platz ist. */
export const rowSpan = (height: number, gap: number, unit: number) => Math.max(1, Math.ceil((height + gap) / unit));

/** Abfrage einer Kachel, so weit sie für „nicht aktuell“ zählt */
export type TileQuery = { isError: boolean; data?: unknown; error?: unknown; dataUpdatedAt?: number };
/** Der Kompass-Rechner antwortet, aber mit Fehler (ist er ganz weg, zeigt das das Schild „Getrennt“): den alten Stand kennzeichnen –
 *  sonst stünde am Wand-iPad nach Stunden „Heute steht nichts mehr an“, obwohl nur das Neuladen scheitert */
export function staleText(q: TileQuery): string | null {
  const answered = typeof (q.error as { status?: unknown } | null)?.status === 'number';
  if (!q.isError || q.data === undefined || !answered) return null;
  return q.dataUpdatedAt ? `Nicht aktuell · Stand ${fmt(new Date(q.dataUpdatedAt), 'HH:mm')}` : 'Nicht aktuell';
}
