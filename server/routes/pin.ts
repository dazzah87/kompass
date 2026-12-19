// Eltern-PIN fürs Wand-iPad – nur HTTP: Regeln, Bremse und Eltern-Modus stecken in parentPin.ts.
import type { Context } from 'hono';
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { clearPin, extendPin, lockPin, pinStatus, resetPinLock, setPin, unlockPin, type PinFail, type PinResult } from '../parentPin.ts';
import { f, json } from '../validate.ts';
import { manage, ok } from './util.ts';

/** Fehler des Moduls als Antwort: Status 1:1, bei 429 zusätzlich retryAfter (Sekunden) */
const fail = (c: Context, r: PinFail) => c.json(r.retryAfter ? { error: r.error, retryAfter: r.retryAfter } : { error: r.error }, r.status);
const done = (c: Context, r: PinResult) => (r.ok ? ok(c) : fail(c, r));

export const pinRoutes = new Hono<Env>()
  .get('/pin', (c) => c.json(pinStatus(c.get('session').id), 200))
  .post('/pin/reset-lock', manage, (c) => done(c, resetPinLock(c.get('user').role)))
  .put('/pin', manage, json({ pin: f.string() }), async (c) => done(c, await setPin(c.get('user').role, c.req.valid('json').pin ?? '')))
  .delete('/pin', manage, (c) => done(c, clearPin(c.get('user').role)))
  /** Entsperren (Wand-iPad): gebremst wie der Login */
  .post('/pin/unlock', json({ pin: f.string() }), async (c) => {
    const r = await unlockPin(c, c.get('session').id, c.req.valid('json').pin ?? '');
    return r.ok ? c.json({ left: r.left }, 200) : fail(c, r);
  })
  .post('/pin/extend', (c) => c.json(extendPin(c.get('session').id), 200))
  .post('/pin/lock', (c) => {
    lockPin(c.get('session').id);
    return ok(c);
  });
