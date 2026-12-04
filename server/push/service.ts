// Erinnerungen versenden: Schluessel verwalten, an Geraete schicken, jede Minute faellige Termine pruefen.
import { APP_NAME, REPO_URL } from '../../shared/app.ts';
import { dueReminders, reminderMessage, type PushMessage } from '../../shared/reminders.ts';
import { getEvents } from '../calendar.ts';
import { getDb, nowIso, save, TZ, type Db } from '../store.ts';
import type { PushSub } from '../schema.ts';
import { encrypt, fromB64u, generateVapidKeys, vapidHeader } from './crypto.ts';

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
  const body = encrypt(Buffer.from(JSON.stringify(msg)), fromB64u(sub.p256dh), fromB64u(sub.auth));
  let status: number;
  try {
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
  if (status >= 200 && status < 300) { sub.lastOkAt = nowIso(); save(); return 'ok'; }
  console.warn(`Erinnerung an ${sub.device}: Push-Dienst antwortet ${status}`);
  return 'failed';
}

/** Alle Geraete einer Person; liefert, wie viele erreicht wurden */
export async function sendToUser(userId: string, msg: PushMessage): Promise<number> {
  const subs = getDb().pushSubs.filter((s) => s.userId === userId);
  const results = await Promise.all(subs.map((s) => sendTo(s, msg)));
  return results.filter((r) => r === 'ok').length;
}

/** Eine Runde: alles seit der letzten Pruefung bis jetzt */
export async function checkReminders(now = Date.now()): Promise<number> {
  const db = getDb();
  const last = db.remindersCheckedAt ? Date.parse(db.remindersCheckedAt) : now - 60_000;
  db.remindersCheckedAt = new Date(now).toISOString();
  save();
  const userIds = new Set(db.pushSubs.map((s) => s.userId));
  const users = db.users.filter((u) => userIds.has(u.id));
  if (!users.length || now <= last) return 0;
  // Vorlauf hoechstens 2 Std. -> Termine bis dahin laden
  const events = await getEvents(new Date(last - 60_000), new Date(now + 3 * 3600_000));
  const due = dueReminders(events, users, last, now);
  await Promise.all(due.map((d) => sendToUser(d.userId, reminderMessage(d.event, now, TZ))));
  return due.length;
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
