// API: Bereich „HomeKit“ – Senderlogos und „Läuft gerade“ fürs Radio (das Radio selbst spielt im Browser, AirPlay wählt Safari).
// Nur, wenn „HomeKit“ eingeschaltet ist (sonst 404).
import { Hono, type MiddlewareHandler } from 'hono';
import { stationById } from '../../shared/home.ts';
import type { Env } from '../auth.ts';
import { stationLogo } from '../home/logos.ts';
import { onAir } from '../home/onAir.ts';
import { getDb } from '../store.ts';
import { notFound } from './util.ts';

export const homeOn: MiddlewareHandler<Env> = async (c, next) => (getDb().settings.features.home ? next() : notFound(c));

export const homeRoutes = new Hono<Env>()
  .get('/home/logo/:id', homeOn, async (c) => {
    const s = stationById(c.req.param('id'));
    const logo = s ? await stationLogo(s) : null;
    if (!logo) return notFound(c);
    return c.body(new Uint8Array(logo.data), 200, { 'Content-Type': logo.type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
  })
  .get('/home/onair/:id', homeOn, async (c) => {
    const s = stationById(c.req.param('id'));
    if (!s) return notFound(c);
    c.header('Cache-Control', 'no-store');
    return c.json(await onAir(s));
  });
