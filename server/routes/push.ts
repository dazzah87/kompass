// Erinnerungen: Geraete an- und abmelden, Vorlauf/Umfang einstellen, Testnachricht. Nur Eltern/Admin (nicht das Wand-Display).
import { createECDH } from 'node:crypto';
import { Hono } from 'hono';
import { deviceName, isPushEndpoint, normalizeReminders } from '../../shared/reminders.ts';
import type { PushDevice, ReminderPrefs } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { getDb, nowIso, save, uid } from '../store.ts';
import { publicUser } from '../people.ts';
import type { PushSub } from '../schema.ts';
import { pruneDevices, pushFailure, sendToUser, testMessage, vapidKeys } from '../push/send.ts';
import { pushFailing } from '../../shared/health.ts';
import { getCheckError, getLastPause } from '../push/service.ts';
import { macSleepMinutes } from '../macSleep.ts';
import type { ReminderHealth } from '../../shared/sleep.ts';
import { f, json, whole } from '../validate.ts';
import { bad, manage, notFound, ok } from './util.ts';

export const MAX_DEVICES_PER_USER = 10;

/** Echter Punkt auf der Kurve P-256 (sonst scheitert später jedes Verschlüsseln für dieses Gerät) */
const onCurve = (b64: string): boolean => {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  try { ecdh.computeSecret(Buffer.from(b64, 'base64url')); return true; } catch { return false; }
};
const keyOk = (v: unknown, len: number): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]+={0,2}$/.test(v) && Buffer.from(v, 'base64url').length === len;
/** „Nicht zugestellt seit …“ erst, wenn es wirklich gestört ist (gleiche Regel wie der Hinweis, shared/health.ts) */
const failedSince = (id: string) => { const f = pushFailure(id); return f && pushFailing(f) ? f.since : null; };
const device = ({ id, device: name, createdAt, lastOkAt }: PushSub): PushDevice => ({ id, device: name, createdAt, lastOkAt, failedSince: failedSince(id) });

/** Anmeldung eines Geraets: PushSubscription.toJSON() aus dem Browser */
const SubscriptionIn = { endpoint: f.string(), keys: f.nested<{ p256dh?: unknown; auth?: unknown }>() };

export const pushRoutes = new Hono<Env>()
  /** Kommen Erinnerungen an? Ruhezustand des Macs, zuletzt verpasste, Zahl der Geräte (alle Logins), Geräte ohne Zustellung
   *  (`failing`) und scheiternde Prüfung (`checkError`) – Hinweise daraus in shared/health.ts */
  .get('/push/health', manage, async (c) => {
    const subs = pruneDevices();
    const owner = (id: string) => getDb().users.find((u) => u.id === id)?.displayName ?? '?';
    const failing = subs.flatMap((s) => { const f = pushFailure(s.id); return f ? [{ device: s.device, owner: owner(s.userId), ...f }] : []; });
    return c.json({ sleepMinutes: await macSleepMinutes(), pause: getLastPause(), devices: subs.length, failing, checkError: getCheckError() } satisfies ReminderHealth);
  })
  .get('/push/key', manage, (c) => c.json({ publicKey: vapidKeys().publicKey }))

  .get('/push/subscriptions', manage, (c) =>
    c.json(pruneDevices().filter((s) => s.userId === c.get('user').id).map(device)))

  .post('/push/subscriptions', manage, json(SubscriptionIn), (c) => {
    const b = c.req.valid('json');
    const keys = b.keys && typeof b.keys === 'object' ? b.keys : {};
    if (!isPushEndpoint(b.endpoint)) return bad(c, 'Unbekannter Push-Dienst');
    const { p256dh, auth } = keys;
    if (!keyOk(p256dh, 65) || Buffer.from(p256dh, 'base64url')[0] !== 4 || !onCurve(p256dh) || !keyOk(auth, 16)) return bad(c, 'Schlüssel ungültig');
    const db = getDb();
    const user = c.get('user');
    // dasselbe Geraet meldet sich erneut an (z. B. neuer Schluessel) -> ersetzen statt doppeln
    db.pushSubs = db.pushSubs.filter((s) => s.endpoint !== b.endpoint);
    if (db.pushSubs.filter((s) => s.userId === user.id).length >= MAX_DEVICES_PER_USER) return bad(c, `Höchstens ${MAX_DEVICES_PER_USER} Geräte`);
    const sub: PushSub = {
      id: uid(), userId: user.id, sessionId: c.get('session').id, endpoint: b.endpoint, p256dh, auth,
      device: deviceName(c.req.header('user-agent') ?? ''), createdAt: nowIso(), lastOkAt: null,
    };
    db.pushSubs.push(sub);
    save(); // betrifft nur diesen Login – keine Live-Meldung an andere Geräte
    return c.json(device(sub), 201);
  })

  .delete('/push/subscriptions/:id', manage, (c) => {
    const db = getDb();
    const sub = db.pushSubs.find((s) => s.id === c.req.param('id') && s.userId === c.get('user').id);
    if (!sub) return notFound(c);
    db.pushSubs = db.pushSubs.filter((s) => s !== sub);
    save(); // betrifft nur diesen Login – keine Live-Meldung an andere Geräte
    return ok(c);
  })

  .post('/push/test', manage, async (c) => {
    const user = c.get('user');
    const total = pruneDevices().filter((s) => s.userId === user.id).length;
    if (!total) return bad(c, 'Auf keinem Gerät eingeschaltet');
    return c.json({ sent: await sendToUser(user.id, testMessage()), total }, 200);
  })

  // Ausführliche Prüfung in normalizeReminders (Unbekanntes ⇒ Standard)
  .put('/me/reminders', manage, whole<ReminderPrefs>(), (c) => {
    const user = c.get('user');
    user.reminders = normalizeReminders(c.req.valid('json'));
    save('users');
    return c.json(publicUser(user));
  });
