// Hinweise am Zahnrad: eine fertige Liste (server/problems.ts) – nur Eltern; Sicherung nur für Admins.
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { problemsFor } from '../problems.ts';
import { manage } from './util.ts';

export const problemRoutes = new Hono<Env>().get('/problems', manage, async (c) =>
  c.json(await problemsFor(c.get('user').role === 'admin')),
);
