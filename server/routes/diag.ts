// Meldungen aus der App an den Kompass-Rechner: Abstürze (Fehlergrenze) landen im Server-Log – nichts verlässt den Rechner.
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { allowReport, logLine } from '../clientErrors.ts';
import { f, json } from '../validate.ts';
import { ok } from './util.ts';

export const diagRoutes = new Hono<Env>()
  /** Absturz in der App melden (alle angemeldeten Geräte; gebremst je Sitzung, sonst still verworfen) */
  .post('/client-error', json({ message: f.string(), stack: f.string(), view: f.string(), version: f.string() }), (c) => {
    if (allowReport(c.get('session').id)) console.warn(logLine(c.req.valid('json'), c.get('user').displayName || c.get('user').username));
    return ok(c);
  });
