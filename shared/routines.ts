// Routinen (rein): Aufgaben-Gruppen wie „Morgenroutine“ und „Abendroutine“, optional erst ab einer Uhrzeit sichtbar.
import { isTime } from './dates.ts';
import { cleanText } from './text.ts';
import type { Todo } from './todo-types.ts';
import { addDay, localDay, msOfLocalDay } from './zone.ts';

/** id = fest (Aufgaben verweisen darauf) · from = HH:MM, ab der die offenen Aufgaben des Tages erscheinen (null = immer) ·
 *  until = HH:MM, bis wann sie dastehen (null/fehlt = bis die nächste Routine beginnt; danach still ausgeblendet) */
export interface Routine {
  id: string;
  name: string;
  from: string | null;
  until?: string | null;
}

export const MAX_ROUTINES = 6;
/** Morgenroutine endet mittags – sonst stünde „Anziehen“ bis zur Abendroutine (18:00) offen da */
export const MORNING_UNTIL = '12:00';
export const DEFAULT_ROUTINES: Routine[] = [
  { id: 'morning', name: 'Morgenroutine', from: '05:00', until: MORNING_UNTIL },
  { id: 'evening', name: 'Abendroutine', from: '18:00' },
];

const ID = /^[a-z0-9-]{1,40}$/;

/** Nur gültige Einträge übernehmen (Name Pflicht, id eindeutig, höchstens MAX_ROUTINES); kein Array ⇒ undefined */
export function normalizeRoutines(raw: unknown): Routine[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: Routine[] = [];
  for (const r of raw as Partial<Routine>[]) {
    const name = cleanText(r?.name, 30);
    if (!r || typeof r.id !== 'string' || !ID.test(r.id) || !name || out.some((x) => x.id === r.id)) continue;
    const from = isTime(r.from) ? r.from : null;
    const until = from && isTime(r.until) && r.until !== from ? r.until : null;
    out.push(until ? { id: r.id, name, from, until } : { id: r.id, name, from }); // ohne Ende kein Feld (wie bisher gespeichert)
    if (out.length === MAX_ROUTINES) break;
  }
  return out;
}

/** Routine einer Aufgabe – gelöschte oder unbekannte zählen als „keine“ */
export const routineOf = (t: Pick<Todo, 'routine'>, routines: Routine[]) =>
  t.routine ? routines.find((r) => r.id === t.routine) : undefined;

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Zeitfenster einer Routine mit Uhrzeit: von ihrer Uhrzeit bis zum Beginn der nächsten Routine mit Uhrzeit
 *  (auch über Mitternacht: Abendroutine 18:00 bis 05:00). Gibt es keine andere Uhrzeit: bis Mitternacht.
 *  Mit eigenem Ende („bis 12:00“) endet es früher – nie später als der Beginn der nächsten Routine. */
export function routineWindow(r: Routine, routines: Routine[]): { from: string; end: string } | null {
  if (!r.from) return null;
  const starts = [...new Set(routines.map((x) => x.from).filter(isTime))].sort();
  const next = starts.find((x) => x > r.from!) ?? starts.find((x) => x < r.from!);
  const w = { from: r.from, end: next ?? '24:00' };
  return isTime(r.until) && r.until !== r.from && inWindow(r.until, w) ? { from: r.from, end: r.until } : w;
}

/** Liegt die Uhrzeit (HH:MM) im Fenster? end < from ⇒ über Mitternacht */
export const inWindow = (time: string, w: { from: string; end: string }) =>
  w.end > w.from ? time >= w.from && time < w.end : time >= w.from || time < w.end;

/** Gerade dran? Aufgaben einer Routine mit Uhrzeit erscheinen nur in deren Zeitfenster (offen wie erledigt):
 *  ab 05:00 die Morgenroutine, ab 18:00 die Abendroutine – die jeweils andere verschwindet dann. */
export function routineDue(t: Pick<Todo, 'routine'>, routines: Routine[], time: string): boolean {
  const r = routineOf(t, routines);
  const w = r && routineWindow(r, routines);
  return !w || inWindow(time, w);
}

/** Minuten, um die der „Tag“ einer Aufgabe verschoben ist: Routinen beginnen ihren Tag zu ihrer Uhrzeit.
 *  So wird die Abendroutine erst um 18:00 wieder offen – nicht schon um Mitternacht mitten in ihrem Fenster. */
export function routineDayOffset(t: Pick<Todo, 'routine'>, routines: Routine[]): number {
  const from = routineOf(t, routines)?.from;
  return from ? minutes(from) : 0;
}

/** Wechselt gerade eine Routine? Schlüssel der sichtbaren Routinen – ändert er sich, Aufgaben neu laden */
export const activeRoutines = (routines: Routine[], time: string) =>
  routines
    .filter((r) => routineDue({ routine: r.id }, routines, time))
    .map((r) => r.id)
    .join(',');

/** Gerade nicht sichtbare Aufgaben je Routine – für den Hinweis „Abendroutine ab 18:00 · 3“ */
export function routinesLater(todos: Pick<Todo, 'routine'>[], routines: Routine[], time: string) {
  return routines
    .map((r) => ({ routine: r, count: todos.filter((t) => t.routine === r.id && !routineDue(t, routines, time)).length }))
    .filter((x) => x.count > 0);
}

/** Neue Routine: Name „Routine N“, ohne Uhrzeit. Die id ist zufällig und wird nie wiederverwendet –
 *  sonst hingen Aufgaben einer gelöschten Routine plötzlich an der neuen. (getRandomValues geht auch ohne https.) */
export function newRoutine(routines: Routine[]): Routine {
  let id = '';
  do id = `r-${Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  while (routines.some((r) => r.id === id));
  return { id, name: `Routine ${routines.length + 1}`, from: null };
}

/** Tag (YYYY-MM-DD) eines Zeitpunkts, wenn der Tag erst um `offsetMin` (Ortszeit) beginnt. In Ortszeit gerechnet, nicht als
 *  feste Millisekunden: Am Tag der Zeitumstellung läge die Grenze sonst eine Stunde daneben (Abendroutine 18:00 ⇒ 19:00). */
export function shiftedDay(ms: number, offsetMin: number, tz: string): string {
  const day = localDay(ms, tz);
  return offsetMin && msOfLocalDay(ms, tz) < offsetMin * 60_000 ? addDay(day, -1) : day;
}

/** Tag (YYYY-MM-DD), zu dem ein Zeitpunkt für diese Aufgabe gehört: bei Routinen mit Uhrzeit verschoben
 *  (Abendroutine um 00:30 abgehakt ⇒ noch der Vortag, wie beim Wieder-Öffnen). */
export const routineDay = (t: Pick<Todo, 'routine'>, routines: Routine[], ms: number, tz: string) =>
  shiftedDay(ms, routineDayOffset(t, routines), tz);

const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Auswahl „bis“ in den Einstellungen: halbstündlich nach dem Beginn bis zum Beginn der nächsten Routine.
 *  Der letzte Eintrag (value '') ist „kein eigenes Ende“ und zeigt, wann die Routine dann endet (z. B. 05:00, ohne andere 00:00);
 *  ein gespeichertes Ende außerhalb des Rasters bleibt wählbar. */
export function untilChoices(r: Routine, routines: Routine[]): { value: string; label: string }[] {
  if (!r.from) return [];
  const next = routineWindow({ ...r, until: null }, routines)!.end;
  const start = minutes(r.from);
  const span = ((next === '24:00' ? 1440 : minutes(next)) - start + 1440) % 1440 || 1440;
  const out: { value: string; label: string }[] = [];
  for (let m = 30 - (start % 30); m < span; m += 30) out.push({ value: clock(start + m), label: clock(start + m) });
  if (r.until && !out.some((o) => o.value === r.until)) out.push({ value: r.until, label: r.until });
  out.sort((a, b) => ((minutes(a.value) - start + 1440) % 1440) - ((minutes(b.value) - start + 1440) % 1440));
  return [...out, { value: '', label: clock(start + span) }];
}

/** HH:MM aus einem Zeitpunkt (Ortszeit des Geräts) */
export const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
