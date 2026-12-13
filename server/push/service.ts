// Erinnerungen: jede Minute fällige Termine, Aufgaben und die Wochenvorschau prüfen und verschicken (Versand: send.ts).
import { dueReminders, eventWindow, forKids, LOOK_AHEAD_MS, reminderMessage, type PushMessage } from '../../shared/reminders.ts';
import { dueTodoReminders, todoMessage } from '../../shared/todoReminders.ts';
import { listOn } from '../../shared/features.ts';
import { todoPeople } from '../../shared/todos.ts';
import { previewDue, weekPreview } from '../../shared/weekPreview.ts';
import { tripNoticeDue, tripNotices, type TripNotice } from '../../shared/tripNotice.ts';
import { careGivers } from '../../shared/vacationCare.ts';
import { addDay, zonedTime } from '../../shared/zone.ts';
import { schoolFreeLocal } from '../../shared/schoolFree.ts';
import { missedWindow, type Pause } from '../../shared/sleep.ts';
import { getEvents } from '../calendar.ts';
import { today, TZ } from '../config.ts';
import { isFreeDay } from '../holidays.ts';
import { hasParentLogin, kidIds } from '../people.ts';
import { getDb, save, saveLater } from '../store.ts';
import { maintainTodos } from '../todoMaintenance.ts';
import { hideUnused } from '../featureUse.ts';
import { pruneDevices, sendToUser } from './send.ts';
import { expiryNotices } from './expiry.ts';
import { errorKind } from '../errorKind.ts';
import type { ErrorKind } from '../../shared/types.ts';

/** Frei für die Person der Aufgabe: Feiertag/Schulferien oder eigener Termin mit „schulfrei“ (für „an Schultagen“) */
const freeFor = (day: string, memberId: string | null) => isFreeDay(day) || schoolFreeLocal(getDb().events, day, memberId);

/** Bis so weit zurückgestellte Uhr wartet die Prüfung ab, statt Minuten doppelt zu prüfen */
export const CLOCK_BACK_MAX_MS = 3600_000;

/** Eine Runde: alles seit der letzten Pruefung bis jetzt */
export async function checkReminders(now = Date.now()): Promise<number> {
  const db = getDb();
  const last = db.remindersCheckedAt ? Date.parse(db.remindersCheckedAt) : now - 60_000;
  // Uhr zurückgestellt (Zeitabgleich, Sommerzeit-Fehler): bis zur alten Prüfzeit nichts neu prüfen – sonst kämen die
  // Erinnerungen dieser Minuten ein zweites Mal. Mehr als 1 Std. zurück: die alte Zeit war falsch, ab jetzt neu zählen.
  if (now < last && last - now <= CLOCK_BACK_MAX_MS) return 0;
  // nur im Speicher fortschreiben; auf die Platte erst, wenn es Geraete gibt (sonst jede Minute ein Schreibvorgang)
  db.remindersCheckedAt = new Date(now).toISOString();
  const subs = pruneDevices();
  const userIds = new Set(subs.map((s) => s.userId));
  if (!userIds.size || now <= last) return 0;
  // Prüfzeit nur später auf die Platte; wurde etwas verschickt, gleich mit dem nächsten Speichern (sonst käme es nach einem Absturz doppelt)
  saveLater();
  const users = db.users.filter((u) => userIds.has(u.id));
  // aelteres als 15 Min. wird ohnehin nicht nachgeholt (nach langer Pause nicht Tage an Terminen laden)
  const { from, to } = eventWindow(last, now);
  let events: Awaited<ReturnType<typeof getEvents>>, due: ReturnType<typeof dueReminders>, todos: ReturnType<typeof dueTodoReminders>;
  let weekly: typeof users, monday: string | null, week: typeof events, trips: TripNotice[];
  const kids = kidIds();
  const missing: string[] = [];
  const weekMissing: string[] = [];
  try {
    // erledigte Wiederkehr-Aufgaben erst wieder öffnen – sonst fehlt morgens die Erinnerung, wenn kein Gerät
    // nach Mitternacht die Aufgaben geladen hat (Wand-iPad im Ruhemodus, Handys zu)
    maintainTodos(new Date(now));
    events = await getEvents(from, to, missing);
    await notePause(users, last, now, kids);
    due = dueReminders(events, users, last, now, kids, undefined, TZ);
    todos = dueTodoReminders(shownTodos(), users, last, now, TZ, kids, freeFor);
    // Sonntags zur eingestellten Uhrzeit (Standard 18 Uhr): Vorschau auf die kommende Woche, je Login abschaltbar.
    // Im try: scheitert das Laden, holt die nächste Runde auch die Vorschau nach (statt sie endgültig zu verlieren)
    weekly = users.filter((u) => u.reminders.weekly && previewDue(last, now, TZ, u.reminders.weeklyAt));
    monday = weekly[0] ? previewDue(last, now, TZ, weekly[0].reminders.weeklyAt) : null;
    // Fehlt ein Kalender auch hier, sagt die Vorschau es (statt „eine ruhige Woche“ zu versprechen)
    week = monday ? await getEvents(new Date(zonedTime(monday, '00:00', TZ)), new Date(zonedTime(addDay(monday, 7), '00:00', TZ)), weekMissing) : [];
    trips = await tripsTomorrow(last, now, users, kids, missing);
  } catch (e) {
    // Prüfung gescheitert: Zeitpunkt zurücksetzen, damit die nächste Runde diese Minuten nachholt (statt sie still zu überspringen)
    if (db.remindersCheckedAt === new Date(now).toISOString()) db.remindersCheckedAt = new Date(last).toISOString();
    throw e;
  }
  const sends = [
    ...due.map((d) => sendToUser(d.userId, reminderMessage(d.event, now, TZ, forKids(d.event.memberIds, kids, db.members)), true)),
    ...todos.map((d) => sendToUser(d.userId, todoMessage(d.todo, forKids(todoPeople(d.todo), kids, db.members)), true)),
  ];
  if (monday) sends.push(...weekly.map((u) => sendToUser(u.id, incomplete(weekPreview(week, u, monday, TZ, kids), weekMissing), true)));
  missing.push(...weekMissing);
  sends.push(...trips.map((t) => sendToUser(t.userId, t.message, true)), ...expiryNotices(subs, last, now));
  if (sends.length) save();
  await Promise.allSettled(sends);
  // Was da war, ist verschickt. Fehlte ein Kalender ganz (kein Zwischenstand, z. B. direkt nach einem Update), wären
  // seine Erinnerungen still ausgefallen: als Fehler der Prüfung melden (Hinweis am Zahnrad nach 5 Min.)
  if (missing.length) throw new Error(`Kalender nicht geladen, deren Erinnerungen fallen aus: ${[...new Set(missing)].join(', ')}`);
  return sends.length;
}

/** Täglich 18 Uhr: beginnt morgen eine Dienstreise eines Elternteils, Nachricht an die Eltern (shared/tripNotice.ts). Nur mit Kindern. */
async function tripsTomorrow(last: number, now: number, users: Parameters<typeof tripNotices>[1], kids: ReadonlySet<string>, missing: string[]): Promise<TripNotice[]> {
  const tomorrow = kids.size ? tripNoticeDue(last, now, TZ) : null;
  if (!tomorrow) return [];
  const members = getDb().members;
  const parents = careGivers(members.map((m) => ({ ...m, parent: hasParentLogin(m.id) })), today(now)).map((m) => m.id);
  const events = await getEvents(new Date(zonedTime(tomorrow, '00:00', TZ)), new Date(zonedTime(addDay(tomorrow, 1), '00:00', TZ)), missing);
  return tripNotices(events, users, tomorrow, parents, members, TZ);
}

/** Vorschau mit fehlendem Kalender: Hinweis anhängen, damit „Keine Termine“ nicht täuscht */
const incomplete = (msg: PushMessage, missing: string[]): PushMessage =>
  missing.length ? { ...msg, body: `${msg.body} · Ohne ${[...new Set(missing)].join(', ')} (nicht geladen)` } : msg;

/** Zuletzt bemerkte Pause (Mac schlief, Dienst aus) – nur im Speicher; für den Hinweis in den Einstellungen */
let lastPause: Pause | null = null;
export const getLastPause = () => lastPause;
export const resetPause = () => { lastPause = null; };

/** Aufgaben und Listen, die gerade an sind – Ausgeschaltetes erinnert nicht (shared/features.ts) */
const shownTodos = () => { const db = getDb(); return db.todos.filter((t) => listOn(db.settings, t.list)); };

/** Lag zwischen zwei Prüfungen mehr als 15 Min.: zählen, welche Erinnerungen nicht mehr nachgeholt werden */
async function notePause(users: Parameters<typeof dueReminders>[1], last: number, now: number, kids: ReadonlySet<string>) {
  const gap = missedWindow(last, now);
  if (!gap) return;
  const events = await getEvents(new Date(gap.from - 60_000), new Date(gap.to + LOOK_AHEAD_MS));
  let missed = dueReminders(events, users, gap.from, gap.to, kids, Infinity, TZ).length;
  // Aufgaben-Erinnerungen in Halbtages-Stücken (sie rechnen je Kalendertag)
  for (let a = gap.from; a < gap.to; a += 12 * 3600_000) missed += dueTodoReminders(shownTodos(), users, a, Math.min(a + 12 * 3600_000, gap.to), TZ, kids, freeFor, Infinity).length;
  lastPause = { from: new Date(last).toISOString(), to: new Date(now).toISOString(), missed };
  console.warn(`Erinnerungen: Pause ${lastPause.from} – ${lastPause.to}, ${missed} verpasst`);
}

/** Scheitert die Prüfung (seit wann, zuletzt woran) – nur im Speicher; für den Hinweis am Zahnrad */
let checkError: { since: string; message: string; kind: ErrorKind } | null = null;
export const getCheckError = () => checkError;
/** Eine Runde mit Buchführung: Fehler merken (sonst merkt niemand, dass jede Minute scheitert), Erfolg löscht ihn */
export async function runCheck(check: () => Promise<unknown> = checkReminders): Promise<void> {
  try {
    await check();
    checkError = null;
  } catch (e) {
    const message = (e as Error).message.slice(0, 200); // begrenzt: geht an alle Eltern-Logins
    checkError = { since: checkError?.since ?? new Date().toISOString(), message, kind: errorKind(e) };
    console.warn(`Erinnerungen: ${message}`);
  }
}

let timer: NodeJS.Timeout | null = null;
export function startReminders() {
  if (timer) return;
  const tick = () => {
    // nebenbei: Bereiche ausblenden, die vier Wochen niemand benutzt hat (server/featureUse.ts) – darf die Erinnerungen nicht aufhalten
    try { hideUnused(); } catch (e) { console.warn(`Ungenutztes ausblenden: ${(e as Error).message}`); }
    return runCheck();
  };
  // kurz nach jeder vollen Minute pruefen, damit „14:15“ auch um 14:15 ankommt
  const align = () => { timer = setTimeout(() => { void tick(); align(); }, 60_000 - (Date.now() % 60_000) + 2_000); };
  align();
}
