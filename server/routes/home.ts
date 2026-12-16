// API: Bereich „Musik“ – Senderlogos, „Läuft gerade“ und Kurzmeldungen fürs Radio (das Radio selbst spielt im Browser, AirPlay wählt Safari).
// Nur, wenn „Musik“ eingeschaltet ist (sonst 404).
import { Hono, type MiddlewareHandler } from 'hono';
import { stationById } from '../../shared/home.ts';
import type { Env } from '../auth.ts';
import { stationLogo } from '../home/logos.ts';
import { readMitschrift } from '../home/mitschrift.ts';
import { newsFor } from '../home/news.ts';
import { onAir } from '../home/onAir.ts';
import { hasNews } from '../../shared/news.ts';
import { today } from '../config.ts';
import { getDb } from '../store.ts';
import { adminOnly, notFound } from './util.ts';

export const homeOn: MiddlewareHandler<Env> = async (c, next) => (getDb().settings.features.home ? next() : notFound(c));

export const homeRoutes = new Hono<Env>()
  .get('/home/logo/:id', homeOn, async (c) => {
    const s = stationById(c.req.param('id'));
    const logo = s ? await stationLogo(s) : null;
    if (!logo) return notFound(c);
    return c.body(new Uint8Array(logo.data), 200, {
      'Content-Type': logo.type,
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    });
  })
  .get('/home/onair/:id', homeOn, async (c) => {
    const s = stationById(c.req.param('id'));
    if (!s) return notFound(c);
    c.header('Cache-Control', 'no-store');
    return c.json(await onAir(s));
  })
  .get('/home/news/:id', homeOn, async (c) => {
    const s = stationById(c.req.param('id'));
    if (!s || !hasNews(s.id)) return notFound(c);
    c.header('Cache-Control', 'no-store');
    return c.json(await newsFor(s));
  })
  // Mitschrift von „Kurz gemeldet“ zum Nachschärfen (heute und gestern, JSON-Zeilen) – nur Radiotext und Schlagzeilen
  .get('/home/mitschrift', adminOnly, homeOn, async (c) => {
    c.header('Cache-Control', 'no-store');
    c.header('Content-Disposition', `attachment; filename="mitschrift-${today()}.jsonl"`);
    c.header('X-Content-Type-Options', 'nosniff');
    return c.body(await readMitschrift(2), 200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' });
  });
