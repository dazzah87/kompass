// Erinnerungen versenden: Schluessel verwalten, an Geraete schicken, jede Minute faellige Termine pruefen.
import { APP_NAME, REPO_URL } from '../../shared/app.ts';
import { dueReminders, eventWindow, reminderMessage, type PushMessage } from '../../shared/reminders.ts';
import { sessionAlive } from '../auth.ts';
import { dueTodoReminders, todoMessage } from '../../shared/todoReminders.ts';
import { previewDue, weekPreview } from '../../shared/weekPreview.ts';
import { addDay, zonedTime } from '../../shared/zone.ts';
import { canHaveTimetable } from '../../shared/timetable.ts';
import { schoolFreeLocal } from '../../shared/schoolFree.ts';
import { hasParentLogin } from '../routes/family.ts';
import { getEvents } from '../calendar.ts';
import { isFreeDay } from '../holidays.ts';
import { today, TZ } from '../config.ts';
import { getDb, nowIso, save, saveLater, type Db } from '../store.ts';
import { maintainTodos } from '../todoMaintenance.ts';
import type { PushSub } from '../schema.ts';
import { encrypt, fromB64u, generateVapidKeys, vapidHeader } from './crypto.ts';
import { missedWindow, type Pause } from '../../shared/sleep.ts';

/** Kontakt fuer die Push-Dienste (Pflichtangabe bei Apple) */
const SUBJECT = REPO_URL;

export function vapidKeys(): NonNullable<Db['vapid']> {
  const db = getDb();
  if (!db.vapid) { db.vapid = generateVapidKeys(); save(); }
  return db.vapid;
}

export type Sender = (url: string, init: RequestInit) => Promise<{ status: number }>;
let sender: Sender = (url, init) => fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(10_000) });
/** Fuer Tests: Versand abfangen */
export const setSender = (s: Sender) => { sender = s; };

/** Schickt eine Nachricht an ein Geraet. gone = Abo ist abgelaufen und wurde entfernt. */
export async function sendTo(sub: PushSub, msg: PushMessage, ttl = 3600): Promise<'ok' | 'gone' | 'failed'> {
  let status: number;
  try {
    // Verschlüsseln im try: ein unbrauchbarer Geräteschlüssel ist ein fehlgeschlagener Versand, kein Absturz
    const body = encrypt(Buffer.from(JSON.stringify(msg)), fromB64u(sub.p256dh), fromB64u(sub.auth));
    ({ status } = await sender(sub.endpoint, {
      method: 'POST', body: new Uint8Array(body),
      headers: {
        authorization: vapidHeader(sub.endpoint, vapidKeys(), SUBJECT),
        'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream',
        ttl: String(ttl), urgency: 'high', topic: msg.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'kompass',
      },
    }));
  } catch (e) {
    console.warn(`Erinnerung an ${sub.device} nicht zugestellt: ${(e as Error).message}`);
    return 'failed';
  }
  const db = getDb();
  // 404/410: Geraet hat die Erlaubnis entzogen oder die App geloescht -> Abo entfernen
  if (status === 404 || status === 410) { db.pushSubs = db.pushSubs.filter((s) => s.id !== sub.id); save(); return 'gone'; }
  if (status >= 200 && status < 300) { sub.lastOkAt = nowIso(); saveLater(); return 'ok'; }
  console.warn(`Erinnerung an ${sub.device}: Push-Dienst antwortet ${status}`);
  return 'failed';
}

/** Geraete ohne gueltige Anmeldung (abgemeldet, Passwort geaendert, abgelaufen) oder von Wand-Display-Logins entfernen */
export function pruneDevices(): PushSub[] {
  const db = getDb();
  const ok = new Set(db.users.filter((u) => u.role !== 'display').map((u) => u.id));
  const keep = db.pushSubs.filter((s) => ok.has(s.userId) && sessionAlive(s.sessionId));
  if (keep.length !== db.pushSubs.length) { db.pushSubs = keep; save(); }
  return keep;
}

/** Wartezeiten für neue Versuche, wenn der Push-Dienst kurz gestört ist (Netz weg, 429/5xx) – nur bei Erinnerungen */
let retryDelays = [15_000, 60_000];
/** Für Tests: Wartezeiten ersetzen */
export const setRetryDelays = (d: number[]) => { retryDelays = d; };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Eine Erinnerung an ein Gerät, bei vorübergehender Störung noch zweimal versuchen (sonst wäre sie still verloren) */
async function sendWithRetry(sub: PushSub, msg: PushMessage): Promise<'ok' | 'gone' | 'failed'> {
  let r = await sendTo(sub, msg);
  for (const ms of retryDelays) {
    if (r !== 'failed') break;
    await wait(ms);
    r = await sendTo(sub, msg);
  }
  return r;
}

/** Alle Geraete einer Person; liefert, wie viele erreicht wurden. `retry`: bei Störung nach kurzer Pause erneut */
export async function sendToUser(userId: string, msg: PushMessage, retry = false): Promise<number> {
  const subs = pruneDevices().filter((s) => s.userId === userId);
  const results = await Promise.all(subs.map((s) => (retry ? sendWithRetry(s, msg) : sendTo(s, msg))));
  return results.filter((r) => r === 'ok').length;
}

/** An alle Eltern-Logins mit eingeschalteten Geräten (z. B. Belohnung eingelöst). Fehler nur im Protokoll. */
export async function sendToParents(msg: PushMessage): Promise<number> {
  const parents = new Set(getDb().users.filter((u) => u.role !== 'display').map((u) => u.id));
  const subs = pruneDevices().filter((s) => parents.has(s.userId));
  const results = await Promise.all(subs.map((s) => sendTo(s, msg)));
  return results.filter((r) => r === 'ok').length;
}

/** Frei für die Person der Aufgabe: Feiertag/Schulferien oder eigener Termin mit „schulfrei“ (für „an Schultagen“) */
const freeFor = (day: string, memberId: string | null) => isFreeDay(day) || schoolFreeLocal(getDb().events, day, memberId);

/** Kinder = Personen ohne Eltern-Login und unter 18 (wie beim Stundenplan) */
const kidIds = () => new Set(getDb().members.filter((m) => canHaveTimetable({ ...m, parent: hasParentLogin(m.id) }, today())).map((m) => m.id));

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

export const testMessage = (): PushMessage => ({ title: APP_NAME, body: 'Erinnerungen sind auf diesem Gerät eingeschaltet. 👍', url: '/', tag: 'test' });
