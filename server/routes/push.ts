// Erinnerungen: Geraete an- und abmelden, Vorlauf/Umfang einstellen, Testnachricht. Nur Eltern/Admin (nicht das Wand-Display).
import { Hono } from 'hono';
import { deviceName, isPushEndpoint, normalizeReminders } from '../../shared/reminders.ts';
import type { PushDevice } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { getDb, nowIso, publicUser, save, uid } from '../store.ts';
import type { PushSub } from '../schema.ts';
import { pruneDevices, sendToUser, testMessage, vapidKeys } from '../push/service.ts';
import { bad, body, manage, notFound } from './util.ts';

export const pushRoutes = new Hono<Env>();
export const MAX_DEVICES_PER_USER = 10;

const keyOk = (v: unknown, len: number) => typeof v === 'string' && /^[A-Za-z0-9_-]+={0,2}$/.test(v) && Buffer.from(v, 'base64url').length === len;
const device = ({ id, device: name, createdAt, lastOkAt }: PushSub): PushDevice => ({ id, device: name, createdAt, lastOkAt });

pushRoutes.get('/push/key', manage, (c) => c.json({ publicKey: vapidKeys().publicKey }));

pushRoutes.get('/push/subscriptions', manage, (c) =>
  c.json(pruneDevices().filter((s) => s.userId === c.get('user').id).map(device)));

pushRoutes.post('/push/subscriptions', manage, async (c) => {
  const b = await body(c);
  const keys = b.keys ?? {};
  if (!isPushEndpoint(b.endpoint)) return bad(c, 'Unbekannter Push-Dienst');
  if (!keyOk(keys.p256dh, 65) || Buffer.from(keys.p256dh, 'base64url')[0] !== 4 || !keyOk(keys.auth, 16)) return bad(c, 'Schlüssel ungültig');
  const db = getDb();
  const user = c.get('user');
  // dasselbe Geraet meldet sich erneut an (z. B. neuer Schluessel) -> ersetzen statt doppeln
  db.pushSubs = db.pushSubs.filter((s) => s.endpoint !== b.endpoint);
  if (db.pushSubs.filter((s) => s.userId === user.id).length >= MAX_DEVICES_PER_USER) return bad(c, `Höchstens ${MAX_DEVICES_PER_USER} Geräte`);
  const sub: PushSub = {
    id: uid(), userId: user.id, sessionId: c.get('session').id, endpoint: b.endpoint, p256dh: keys.p256dh, auth: keys.auth,
    device: deviceName(c.req.header('user-agent') ?? ''), createdAt: nowIso(), lastOkAt: null,
  };
  db.pushSubs.push(sub);
  save();
  return c.json(device(sub), 201);
});

pushRoutes.delete('/push/subscriptions/:id', manage, (c) => {
  const db = getDb();
  const sub = db.pushSubs.find((s) => s.id === c.req.param('id') && s.userId === c.get('user').id);
  if (!sub) return notFound(c);
  db.pushSubs = db.pushSubs.filter((s) => s !== sub);
  save();
  return c.json({ ok: true });
});

pushRoutes.post('/push/test', manage, async (c) => {
  const user = c.get('user');
  const total = pruneDevices().filter((s) => s.userId === user.id).length;
  if (!total) return bad(c, 'Auf keinem Gerät eingeschaltet');
  return c.json({ sent: await sendToUser(user.id, testMessage()), total });
});

pushRoutes.put('/me/reminders', manage, async (c) => {
  const user = c.get('user');
  user.reminders = normalizeReminders(await body(c));
  save('users');
  return c.json(publicUser(user));
});
