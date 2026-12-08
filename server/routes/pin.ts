// Eltern-PIN fürs Wand-iPad: Eltern legen sie fest; am Wand-iPad entsperrt sie kurz den Eltern-Modus.
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { hashPassword, needsRehash } from '../passwords.ts';
import { checkPin } from '../credentials.ts';
import { clearPinLock, pinLockMs } from '../throttle.ts';
import { isPin } from '../../shared/pin.ts';
import { elevatedUntil, keepAliveElevation, lockAllElevations, lockElevation, unlockElevation } from '../elevation.ts';
import { getDb, save } from '../store.ts';
import { f, json } from '../validate.ts';
import { bad, manage, ok } from './util.ts';

export const pinRoutes = new Hono<Env>()
  /** set = PIN festgelegt · left = Eltern-Modus dieser Sitzung noch so viele ms (oder null). Restzeit statt Uhrzeit:
   *  die Uhr des iPads kann von der des Servers abweichen. */
  .get('/pin', (c) => {
    const until = elevatedUntil(c.get('session').id);
    // locked: PIN nach zu vielen Fehlversuchen gesperrt (Restzeit in ms) – Eltern sehen es am Handy und können sie aufheben
    return c.json({ set: Boolean(getDb().parentPin), left: until === null ? null : until - Date.now(), locked: pinLockMs() }, 200);
  })

  /** Sperre nach Fehlversuchen aufheben – nur echte Eltern-Logins am eigenen Gerät (wer die PIN nicht kennt, soll sie nicht lösen) */
  .post('/pin/reset-lock', manage, (c) => {
    if (c.get('user').role === 'display') return c.json({ error: 'Die Sperre heben Eltern an ihrem eigenen Gerät auf' }, 403);
    clearPinLock();
    return ok(c);
  })

  /** Festlegen/ändern – nur echte Eltern-Logins (nicht das Wand-iPad im Eltern-Modus: sonst ließe sich die PIN dort umstellen) */
  .put('/pin', manage, json({ pin: f.string() }), async (c) => {
    if (c.get('user').role === 'display') return c.json({ error: 'Die PIN ändern Eltern an ihrem eigenen Gerät' }, 403);
    const { pin } = c.req.valid('json');
    if (!isPin(pin)) return bad(c, 'Die PIN hat 4 bis 6 Ziffern');
    getDb().parentPin = await hashPassword(pin);
    clearPinLock(); // neue PIN ⇒ alte Fehlversuche zählen nicht mehr
    lockAllElevations(); // wer mit der alten PIN entsperrt hat, ist wieder draußen
    save('settings'); // Wand-iPad erfährt sofort, dass jetzt eine PIN gilt
    return ok(c);
  })

  .delete('/pin', manage, (c) => {
    if (c.get('user').role === 'display') return c.json({ error: 'Die PIN ändern Eltern an ihrem eigenen Gerät' }, 403);
    getDb().parentPin = null;
    lockAllElevations();
    save('settings');
    return ok(c);
  })

  /** Entsperren (Wand-iPad): gebremst wie der Login */
  .post('/pin/unlock', json({ pin: f.string() }), async (c) => {
    const hash = getDb().parentPin;
    if (!hash) return bad(c, 'Noch keine Eltern-PIN – Eltern legen sie am eigenen Gerät fest (Einstellungen → Kinder)');
    const r = await checkPin(c, c.req.valid('json').pin ?? '', hash);
    if (!r.ok) return r.retryAfter ? c.json({ error: `Zu viele Versuche – bitte in ${Math.ceil(r.retryAfter / 60)} Min. erneut oder am eigenen Handy aufheben (Einstellungen → Kinder)`, retryAfter: r.retryAfter }, 429) : c.json({ error: 'PIN falsch' }, 401);
    // Alter, schwächerer Hash ⇒ mit heutigen Werten neu (nur, wenn die PIN nicht inzwischen geändert wurde)
    if (needsRehash(hash)) {
      try {
        const next = await hashPassword(c.req.valid('json').pin ?? '');
        if (getDb().parentPin === hash) { getDb().parentPin = next; save(); }
      } catch (e) { console.error('PIN-Hash erneuern fehlgeschlagen (alter gilt weiter):', (e as Error).message); }
    }
    return c.json({ left: unlockElevation(c.get('session').id) - Date.now() }, 200);
  })

  /** Eltern arbeiten am Wand-iPad (tippen in ein Formular), haben aber noch nichts gespeichert ⇒ wieder volle Zeit.
   *  Nur, solange der Eltern-Modus noch an ist (ein abgelaufener öffnet so nicht wieder), höchstens 15 Min. nach der PIN. */
  .post('/pin/extend', (c) => {
    const until = keepAliveElevation(c.get('session').id);
    return c.json({ left: until === null ? null : until - Date.now() }, 200);
  })

  .post('/pin/lock', (c) => {
    lockElevation(c.get('session').id);
    return ok(c);
  });
