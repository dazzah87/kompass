// Push versenden: Schlüssel verwalten, an Geräte schicken (mit neuem Versuch bei Störung), abgelaufene Geräte entfernen.
import { APP_NAME, REPO_URL } from '../../shared/app.ts';
import type { PushMessage } from '../../shared/reminders.ts';
import type { PushFailureKind } from '../../shared/sleep.ts';
import { sessionAlive } from '../auth.ts';
import type { PushSub } from '../schema.ts';
import { getDb, nowIso, save, saveLater, type Db } from '../store.ts';
import { encrypt, fromB64u, generateVapidKeys, vapidHeader } from './crypto.ts';

/** Kontakt fuer die Push-Dienste (Pflichtangabe bei Apple) */
const SUBJECT = REPO_URL;

export function vapidKeys(): NonNullable<Db['vapid']> {
  const db = getDb();
  if (!db.vapid) {
    db.vapid = generateVapidKeys();
    save();
  }
  return db.vapid;
}

export type Sender = (url: string, init: RequestInit) => Promise<{ status: number }>;
let sender: Sender = (url, init) => fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(10_000) });
/** Fuer Tests: Versand abfangen */
export const setSender = (s: Sender) => {
  sender = s;
};

/** Zuletzt gescheiterte Zustellung je Gerät (nur im Speicher; bis zur nächsten geklappten) – für den Hinweis am Zahnrad */
const failures = new Map<string, { since: string; lastAt: string; reason: string; kind: PushFailureKind; count: number }>();
const fail = (sub: PushSub, reason: string, kind: PushFailureKind): PushFailureKind => {
  const prev = failures.get(sub.id);
  const now = nowIso();
  failures.set(sub.id, { since: prev?.since ?? now, lastAt: now, reason, kind, count: (prev?.count ?? 0) + 1 });
  console.warn(`Erinnerung an ${sub.device} nicht zugestellt: ${reason}`);
  return kind;
};
/** Geräte, an die zuletzt nichts zugestellt werden konnte */
export const pushFailure = (subId: string) => failures.get(subId) ?? null;
export const resetPushFailures = () => failures.clear();

/** Schickt eine Nachricht an ein Geraet. gone = Abo ist abgelaufen und wurde entfernt. */
export async function sendTo(sub: PushSub, msg: PushMessage, ttl = 3600): Promise<'ok' | 'gone' | PushFailureKind> {
  let status: number, body: Buffer, authorization: string;
  try {
    // Verschlüsseln im try: ein unbrauchbarer Geräteschlüssel ist ein fehlgeschlagener Versand, kein Absturz –
    // aber „abgelehnt“, nicht „nicht erreichbar“: ein neuer Versuch hilft hier nicht
    body = encrypt(Buffer.from(JSON.stringify(msg)), fromB64u(sub.p256dh), fromB64u(sub.auth));
    authorization = vapidHeader(sub.endpoint, vapidKeys(), SUBJECT);
  } catch (e) {
    return fail(sub, `Geräteschlüssel unbrauchbar: ${(e as Error).message}`, 'rejected');
  }
  try {
    ({ status } = await sender(sub.endpoint, {
      method: 'POST',
      body: new Uint8Array(body),
      headers: {
        authorization,
        'content-encoding': 'aes128gcm',
        'content-type': 'application/octet-stream',
        ttl: String(ttl),
        urgency: 'high',
        topic: msg.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'kompass',
      },
    }));
  } catch (e) {
    return fail(sub, (e as Error).message, 'unreachable');
  }
  const db = getDb();
  // 404/410: Geraet hat die Erlaubnis entzogen oder die App geloescht -> Abo entfernen
  if (status === 404 || status === 410) {
    console.warn(`Erinnerungen an ${sub.device} beendet: Push-Dienst kennt das Gerät nicht mehr (${status})`);
    failures.delete(sub.id);
    db.pushSubs = db.pushSubs.filter((s) => s.id !== sub.id);
    save();
    return 'gone';
  }
  if (status >= 200 && status < 300) {
    failures.delete(sub.id);
    sub.lastOkAt = nowIso();
    saveLater();
    return 'ok';
  }
  // 429 und 5xx: Dienst gestört oder überlastet (vorübergehend); übrige 4xx: lehnt dieses Gerät ab (z. B. 403)
  return fail(sub, `Push-Dienst antwortet ${status}`, status === 429 || status >= 500 ? 'unreachable' : 'rejected');
}

/** Geräte, deren Erinnerungen endeten, weil die Anmeldung ablief (nur im Speicher) – für den Hinweis am Zahnrad */
const ended = new Map<string, { device: string; userId: string; at: string }>();
const ENDED_NOTICE_MS = 7 * 86_400_000;
/** Abgelaufene Geräte der letzten 7 Tage, die nicht schon wieder angemeldet sind */
export function endedDevices(now = Date.now()): { device: string; userId: string; at: string }[] {
  const back = (e: { device: string; userId: string }) => getDb().pushSubs.some((s) => s.userId === e.userId && s.device === e.device);
  for (const [id, e] of ended) if (now - Date.parse(e.at) > ENDED_NOTICE_MS || back(e)) ended.delete(id);
  return [...ended.values()];
}
export const resetEnded = () => ended.clear();

/** Geraete ohne gueltige Anmeldung (abgemeldet, Passwort geaendert, abgelaufen) oder von Wand-Display-Logins entfernen */
export function pruneDevices(): PushSub[] {
  const db = getDb();
  const ok = new Set(db.users.filter((u) => u.role !== 'display').map((u) => u.id));
  const keep = db.pushSubs.filter((s) => ok.has(s.userId) && sessionAlive(s.sessionId));
  if (keep.length !== db.pushSubs.length) {
    // nicht still: sonst bleiben Erinnerungen aus und niemand weiß, warum (z. B. Anmeldung nach 30 Tagen abgelaufen)
    for (const s of db.pushSubs) {
      if (keep.includes(s)) continue;
      // abgelaufen (nicht abgemeldet): die Sitzung gibt es noch, nur ihre Zeit ist um ⇒ Hinweis für die Eltern
      const expired =
        ok.has(s.userId) && db.sessions.some((x) => x.id === s.sessionId && x.expiresAt && Date.parse(x.expiresAt) <= Date.now());
      if (expired) ended.set(s.id, { device: s.device, userId: s.userId, at: nowIso() });
      console.warn(`Erinnerungen an ${s.device} beendet: ${expired ? 'Anmeldung abgelaufen' : 'abgemeldet'}`);
    }
    db.pushSubs = keep;
    save();
  }
  return keep;
}

/** Wartezeiten für neue Versuche, wenn der Push-Dienst kurz gestört ist (Netz weg, 429/5xx) – nur bei Erinnerungen */
let retryDelays = [15_000, 60_000];
/** Für Tests: Wartezeiten ersetzen */
export const setRetryDelays = (d: number[]) => {
  retryDelays = d;
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Neue Versuche bei vorübergehender Störung (sonst wäre die Erinnerung still verloren). Laufen neben der Prüfrunde her:
 *  die Runde wartet nicht darauf, sonst hielte ein gestörtes Handy eine Minute lang die Erinnerungen aller auf. */
async function retryLater(subId: string, msg: PushMessage) {
  for (const ms of retryDelays) {
    await wait(ms);
    const sub = pruneDevices().find((s) => s.id === subId);
    if (!sub) return; // inzwischen abgemeldet
    if ((await sendTo(sub, msg)) !== 'unreachable') return; // „rejected“: endgültig abgelehnt, ein neuer Versuch hilft nicht
  }
}

/** Alle Geraete einer Person; liefert, wie viele sofort erreicht wurden. `retry`: bei Störung später erneut */
export async function sendToUser(userId: string, msg: PushMessage, retry = false): Promise<number> {
  const subs = pruneDevices().filter((s) => s.userId === userId);
  const results = await Promise.all(
    subs.map(async (s) => {
      const r = await sendTo(s, msg);
      if (retry && r === 'unreachable')
        void retryLater(s.id, msg).catch((e: unknown) => console.warn(`Erinnerung: neuer Versuch gescheitert: ${(e as Error).message}`));
      return r;
    }),
  );
  return results.filter((r) => r === 'ok').length;
}

/** An alle Eltern-Logins mit eingeschalteten Geräten (z. B. Belohnung eingelöst). Fehler nur im Protokoll. */
export async function sendToParents(msg: PushMessage): Promise<number> {
  const parents = new Set(
    getDb()
      .users.filter((u) => u.role !== 'display')
      .map((u) => u.id),
  );
  const subs = pruneDevices().filter((s) => parents.has(s.userId));
  const results = await Promise.all(subs.map((s) => sendTo(s, msg)));
  return results.filter((r) => r === 'ok').length;
}

export const testMessage = (): PushMessage => ({
  title: APP_NAME,
  body: 'Erinnerungen sind auf diesem Gerät eingeschaltet. 👍',
  url: '/',
  tag: 'test',
});
