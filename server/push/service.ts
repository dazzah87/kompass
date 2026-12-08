// Erinnerungen: jede Minute fällige Termine, Aufgaben und die Wochenvorschau prüfen und verschicken (Versand: send.ts).
import { dueReminders, eventWindow, reminderMessage } from '../../shared/reminders.ts';
import { dueTodoReminders, todoMessage } from '../../shared/todoReminders.ts';
import { previewDue, weekPreview } from '../../shared/weekPreview.ts';
import { addDay, zonedTime } from '../../shared/zone.ts';
import { schoolFreeLocal } from '../../shared/schoolFree.ts';
import { missedWindow, type Pause } from '../../shared/sleep.ts';
import { getEvents } from '../calendar.ts';
import { TZ } from '../config.ts';
import { isFreeDay } from '../holidays.ts';
import { kidIds } from '../people.ts';
import { getDb, save, saveLater } from '../store.ts';
import { maintainTodos } from '../todoMaintenance.ts';
import { pruneDevices, sendToUser } from './send.ts';

/** Frei für die Person der Aufgabe: Feiertag/Schulferien oder eigener Termin mit „schulfrei“ (für „an Schultagen“) */
const freeFor = (day: string, memberId: string | null) => isFreeDay(day) || schoolFreeLocal(getDb().events, day, memberId);

/** Eine Runde: alles seit der letzten Pruefung bis jetzt */
export async function checkReminders(now = Date.now()): Promise<number> {
  const db = getDb();
  const last = db.remindersCheckedAt ? Date.parse(db.remindersCheckedAt) : now - 60_000;
  // nur im Speicher fortschreiben; auf die Platte erst, wenn es Geraete gibt (sonst jede Minute ein Schreibvorgang)
  db.remindersCheckedAt = new Date(now).toISOString();
  const userIds = new Set(pruneDevices().map((s) => s.userId));
  if (!userIds.size || now <= last) return 0;
  // Prüfzeit nur später auf die Platte; wurde etwas verschickt, gleich mit dem nächsten Speichern (sonst käme es nach einem Absturz doppelt)
  saveLater();
  const users = db.users.filter((u) => userIds.has(u.id));
  // aelteres als 15 Min. wird ohnehin nicht nachgeholt (nach langer Pause nicht Tage an Terminen laden)
  const { from, to } = eventWindow(last, now);
  let events: Awaited<ReturnType<typeof getEvents>>, due: ReturnType<typeof dueReminders>, todos: ReturnType<typeof dueTodoReminders>;
  const kids = kidIds();
  try {
    // erledigte Wiederkehr-Aufgaben erst wieder öffnen – sonst fehlt morgens die Erinnerung, wenn kein Gerät
    // nach Mitternacht die Aufgaben geladen hat (Wand-iPad im Ruhemodus, Handys zu)
    maintainTodos(new Date(now));
    events = await getEvents(from, to);
    await notePause(users, last, now, kids);
    due = dueReminders(events, users, last, now, kids);
    todos = dueTodoReminders(db.todos, users, last, now, TZ, kids, freeFor);
  } catch (e) {
    // Prüfung gescheitert: Zeitpunkt zurücksetzen, damit die nächste Runde diese Minuten nachholt (statt sie still zu überspringen)
    if (db.remindersCheckedAt === new Date(now).toISOString()) db.remindersCheckedAt = new Date(last).toISOString();
    throw e;
  }
  const sends = [
    ...due.map((d) => sendToUser(d.userId, reminderMessage(d.event, now, TZ), true)),
    ...todos.map((d) => sendToUser(d.userId, todoMessage(d.todo), true)),
  ];
  // Sonntags zur eingestellten Uhrzeit (Standard 18 Uhr): Vorschau auf die kommende Woche, je Login abschaltbar
  const weekly = users.filter((u) => u.reminders.weekly && previewDue(last, now, TZ, u.reminders.weeklyAt));
  const [firstWeekly] = weekly;
  const monday = firstWeekly ? previewDue(last, now, TZ, firstWeekly.reminders.weeklyAt) : null;
  if (monday) {
    const week = await getEvents(new Date(zonedTime(monday, '00:00', TZ)), new Date(zonedTime(addDay(monday, 7), '00:00', TZ)));
    sends.push(...weekly.map((u) => sendToUser(u.id, weekPreview(week, u, monday, TZ, kids), true)));
  }
  if (sends.length) save();
  await Promise.allSettled(sends);
  return sends.length;
}

/** Zuletzt bemerkte Pause (Mac schlief, Dienst aus) – nur im Speicher; für den Hinweis in den Einstellungen */
let lastPause: Pause | null = null;
export const getLastPause = () => lastPause;
export const resetPause = () => { lastPause = null; };

/** Lag zwischen zwei Prüfungen mehr als 15 Min.: zählen, welche Erinnerungen nicht mehr nachgeholt werden */
async function notePause(users: Parameters<typeof dueReminders>[1], last: number, now: number, kids: ReadonlySet<string>) {
  const gap = missedWindow(last, now);
  if (!gap) return;
  const events = await getEvents(new Date(gap.from - 60_000), new Date(gap.to + 3 * 3600_000));
  let missed = dueReminders(events, users, gap.from, gap.to, kids, Infinity).length;
  // Aufgaben-Erinnerungen in Halbtages-Stücken (sie rechnen je Kalendertag)
  for (let a = gap.from; a < gap.to; a += 12 * 3600_000) missed += dueTodoReminders(getDb().todos, users, a, Math.min(a + 12 * 3600_000, gap.to), TZ, kids, freeFor, Infinity).length;
  lastPause = { from: new Date(last).toISOString(), to: new Date(now).toISOString(), missed };
  console.warn(`Erinnerungen: Pause ${lastPause.from} – ${lastPause.to}, ${missed} verpasst`);
}

let timer: NodeJS.Timeout | null = null;
export function startReminders() {
  if (timer) return;
  const tick = () => checkReminders().catch((e) => console.warn(`Erinnerungen: ${(e as Error).message}`));
  // kurz nach jeder vollen Minute pruefen, damit „14:15“ auch um 14:15 ankommt
  const align = () => { timer = setTimeout(() => { void tick(); align(); }, 60_000 - (Date.now() % 60_000) + 2_000); };
  align();
}
