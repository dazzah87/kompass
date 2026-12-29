// „Mein Tag“ fürs Kind (rein): Bild zur Aufgabe, Tageszeit, Sterne der Woche.
import { holidaysOn } from './holidays.ts';
import { schoolFreeOn, type SchoolFreeLike } from './schoolFree.ts';
import type { CalendarEvent, Member, Role, Todo } from './types.ts';
import { weekday } from './zone.ts';
import { allDoneText, timeSay } from './kidSay.ts';
import { routineOf, type Routine } from './routines.ts';
import { canHaveTimetable } from './timetable.ts';

/** Bekannte Alltagswoerter ⇒ Bild, falls der Titel nicht schon mit einem Emoji beginnt */
const ICONS: [RegExp, string][] = [
  [/wäsche/i, '🧺'],
  [/staubsaug|saugen|fegen/i, '🧹'],
  [/einkauf/i, '🛒'],
  [/zähne|zahn/i, '🦷'],
  [/schul|ranzen|tasche/i, '🎒'],
  [/bett/i, '🛏️'],
  [/anzieh|kleid|socken/i, '👕'],
  // Musik vor Lernen: „Klavier üben“ ⇒ 🎵, „Diktat üben“ ⇒ ✏️
  [/instrument|klavier|gitarre|flöte|geige|trompete|schlagzeug|cello|musik/i, '🎵'],
  [/hausaufgab|lern|üben/i, '✏️'],
  [/aufräum|zimmer|spielzeug/i, '🧸'],
  [/händ|wasch/i, '🧼'],
  // eigenes Bild: Wer nicht liest, kann „Spülmaschine ausräumen“ sonst nicht von „Tisch decken“ unterscheiden
  [/geschirr|spülmasch/i, '🧽'],
  [/tisch/i, '🍽️'],
  [/müll|abfall|tonne/i, '🗑️'],
  [/pflanz|blume|gieß/i, '🪴'],
  [/hund|katze|füttern|tier/i, '🐾'],
  [/lesen|buch/i, '📖'],
  [/dusch/i, '🚿'],
  [/bad|baden/i, '🛁'],
  [/haar|kämm/i, '🪮'],
  [/frühstück|essen/i, '🥣'],
  [/schuh/i, '👟'],
  [/toilette|klo|pipi/i, '🚽'],
  [/creme|cremen/i, '🧴'],
];
const LEADING = /^(\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic})*)\s*/u;

export function choreIcon(title: string): { icon: string; text: string } {
  const m = LEADING.exec(title);
  if (m?.[1]) return { icon: m[1], text: title.slice(m[0].length) || title };
  return { icon: ICONS.find(([re]) => re.test(title))?.[1] ?? '⭐', text: title };
}

export type Slot = 'Morgens' | 'Mittags' | 'Abends' | 'Heute';
export const SLOTS: Slot[] = ['Morgens', 'Mittags', 'Abends', 'Heute'];

/** Nach Erinnerungs-Uhrzeit sortieren, sonst nach der Uhrzeit der Routine (Morgenroutine ab 05:00 ⇒ „Morgens“); ohne Uhrzeit: „Heute“ */
export function slotOf(t: Pick<Todo, 'remind' | 'routine'>, routines: Routine[] = []): Slot {
  const time = t.remind?.time ?? routineOf(t, routines)?.from;
  const h = time ? Number(time.slice(0, 2)) : NaN;
  if (Number.isNaN(h)) return 'Heute';
  return h < 11 ? 'Morgens' : h < 16 ? 'Mittags' : 'Abends';
}

/** Reihenfolge der Liste ohne Überschriften: morgens, mittags, abends, dann ohne Uhrzeit; sonst bleibt die Reihenfolge */
export const inDayOrder = <T extends Pick<Todo, 'remind' | 'routine'>>(todos: T[], routines: Routine[] = []): T[] =>
  SLOTS.flatMap((s) => todos.filter((t) => slotOf(t, routines) === s));

export interface DoneLog {
  todoId: string;
  memberId: string;
  day: string;
}

/** Sterne = erledigte Aufgaben seit Montag (je Aufgabe und Tag einer); `before` = nur Tage davor (für die Vorwoche) */
export const weekStars = (log: DoneLog[], memberId: string, weekStart: string, before?: string) =>
  log.filter((l) => l.memberId === memberId && l.day >= weekStart && (!before || l.day < before)).length;

/** Gehoert die Aufgabe auf „Mein Tag“ (today = YYYY-MM-DD)? Heute erledigte bleiben sichtbar (Erfolg zeigen).
 *  woechentlich mit Wochentag: nur an dem Tag · monatlich mit Tag: nur an dem Tag · einmalig mit Datum: ab dem Datum ·
 *  an Schultagen: nur, wenn heute Schule ist (`schoolDay`) · ohne Erinnerungstag: wie bisher jeden Tag (bis erledigt). */
export function showsToday(
  t: Pick<Todo, 'repeat' | 'remind' | 'done' | 'doneAt'>,
  today: string,
  doneDay?: string | null,
  schoolDay = true,
): boolean {
  if (t.done && doneDay === today) return true;
  if (t.repeat === 'school') return schoolDay; // nur an Schultagen (Wochenende, Feiertage, Ferien: nicht)
  const r = t.remind;
  if (t.repeat === 'weekly' && r?.weekday) return weekday(today) === r.weekday;
  if (t.repeat === 'monthly' && r?.monthDay) return Number(today.slice(8)) === r.monthDay;
  if (t.repeat === 'none' && r?.date) return r.date <= today;
  return true;
}

/** Am Wand-iPad heute selbst angelegt? Dann gibt es dafür erst ab morgen Sterne (sonst: anlegen, abhaken, Stern …).
 *  Aufgaben der Eltern zählen sofort. createdDay/today = YYYY-MM-DD. */
export const starsFromTomorrow = (createdDay: string, createdOnWall: boolean, today: string) => createdOnWall && createdDay >= today;

/** Warnen, bevor ein Kind ein Login bekommt: Es gibt keine Kind-Rolle – jedes Login außer dem Wand-iPad hat Elternrechte
 *  (Eltern-PIN, Einstellungen, Sterne), und die Person zählt danach nicht mehr als Kind. */
export const kidLoginWarning = (m: Pick<Member, 'birthday' | 'relative'> | undefined, role: Role, today: string) =>
  !!m && role !== 'display' && canHaveTimetable({ ...m, parent: false }, today);

/** Wer bekommt den Stern? Die Person der Aufgabe – bei Aufgaben für alle das Kind, das in „Mein Tag“ abhakt. */
export const starFor = (t: Pick<Todo, 'memberId'>, by: string | null | undefined) => t.memberId ?? by ?? null;

type DayTodo = Pick<Todo, 'list' | 'memberId' | 'repeat' | 'remind' | 'done' | 'doneAt'>;
/** Aufgaben für „Mein Tag“: eigene + (wenn die Spalte „Alle“ an ist) die für alle – jeweils nur, was heute dran ist.
 *  dayOf = Tag (YYYY-MM-DD) eines Zeitpunkts in Ortszeit; schoolDay = ist heute Schule? */
export function kidDayTodos<T extends DayTodo>(
  todos: T[],
  memberId: string,
  today: string,
  dayOf: (iso: string) => string,
  family: boolean,
  schoolDay = true,
): T[] {
  return todos.filter(
    (t) =>
      t.list === 'chores' &&
      (t.memberId === memberId || (family && t.memberId === null)) &&
      showsToday(t, today, t.doneAt ? dayOf(t.doneAt) : null, schoolDay),
  );
}

/** Woche als kleine Sterne-Reihe: höchstens `max` Sterne, Rest als „+N“ */
export const weekRow = (week: number, max = 7) => ({ stars: Math.min(Math.max(0, week), max), more: Math.max(0, week - max) });

/** Frei laut Kalender? Feiertage/Schulferien stehen dort als Ganztags-Einträge (origin 'holiday', Ende ausschließlich);
 *  dazu eigene Termine mit „schulfrei“ für das Kind bzw. die ganze Familie (shared/schoolFree.ts). */
export const freeByEvents =
  (events: (Pick<CalendarEvent, 'origin' | 'calendarName'> & SchoolFreeLike)[], memberId: string | null = null) =>
  (day: string) =>
    holidaysOn(events, day).length > 0 || schoolFreeOn(events, day, memberId).length > 0;

/** Vorlesen in „Mein Tag“ (für Kinder, die noch nicht lesen): offene Aufgaben mit Uhrzeit, sonst Lob */
export function readAloud(name: string, todos: (Pick<Todo, 'title' | 'done' | 'remind'> & { memberId?: string | null })[]): string {
  const open = todos.filter((t) => !t.done);
  if (!todos.length) return `Hallo ${name}! Heute hast du nichts zu tun.`;
  if (!open.length) return allDoneText(name);
  const items = open.map((t) => {
    const title = choreIcon(t.title).text;
    // „für alle“ wie auf der Karte: die Aufgabe gehört der ganzen Familie (memberId null)
    return [title, t.remind?.time && `um ${timeSay(t.remind.time)}`, t.memberId === null && 'für alle'].filter(Boolean).join(', ');
  });
  return `Hallo ${name}! Noch ${open.length === 1 ? 'eine Aufgabe' : `${open.length} Aufgaben`}: ${items.join('. ')}.`;
}

/** Macht dieses Abhaken (eine Aufgabe oder eine ganze Routine) den Tag komplett? Dann feiern. */
export const finishesDay = (todos: Pick<Todo, 'id' | 'done'>[], ids: string[]) =>
  todos.some((t) => ids.includes(t.id) && !t.done) && todos.every((t) => ids.includes(t.id) || t.done);

/** Unterzeile einer fertigen Spalte (Aufgaben). Kind: wie „Mein Tag“ – offene Aufgaben „für alle“ zählen mit */
export const doneText = (kid: boolean, familyOpen: number) =>
  kid && familyOpen > 0 ? `Deine erledigt – noch ${familyOpen} für alle` : `Alles erledigt – super!${kid ? ' ⭐' : ''}`;
