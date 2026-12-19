// Gemeinsame Helfer fuer Routen: Eingaben bereinigen, Fehlerantworten, Rollen-Waechter.
import type { Context, MiddlewareHandler } from 'hono';
import type { Env } from '../auth.ts';
import { kidsMayCreate, lockedWall, parentUse, pinRequired } from '../elevation.ts';
import { requireRole } from '../auth.ts';
import { getDb } from '../store.ts';
import { cleanText } from '../../shared/text.ts';

/** Einzeiliger Text: bereinigt (keine Steuerzeichen/Richtungs-Tricks) und gekuerzt */
export const str = (v: unknown, max = 200) => cleanText(v, max);
export const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
export { isDateKey } from '../../shared/dates.ts';
export const bad = (c: Context, msg: string) => c.json({ error: msg }, 400);
export const notFound = (c: Context) => c.json({ error: 'nicht gefunden' }, 404);
/** Erfolg ohne weitere Daten */
export const ok = (c: Context) => c.json({ ok: true as const }, 200);
/** Verweis auf eine existierende Person, sonst null (= ganze Familie) */
export const memberRef = (v: unknown) => (getDb().members.some((m) => m.id === v) ? (v as string) : null);
/** Eltern und Admin duerfen verwalten, das Wand-Display nicht */
export const manage = requireRole('admin', 'member');
export const adminOnly = requireRole('admin');

/** Wand-iPad: nur im Eltern-Modus (Eltern-PIN) – z. B. Termine ändern/löschen */
export const wallPin: MiddlewareHandler<Env> = async (c, next) => {
  if (lockedWall(c.get('user'), c.get('session'))) return pinRequired(c);
  parentUse(c);
  return next();
};
/** Wand-iPad: Anlegen nur, wenn Kinder dürfen (Einstellung) oder im Eltern-Modus */
// Dürfen Kinder ohnehin anlegen, verlängert Anlegen den Eltern-Modus nicht (sonst bliebe er offen, solange Kinder tippen)
export const wallCreate: MiddlewareHandler<Env> = async (c, next) => {
  if (kidsMayCreate()) return next();
  if (lockedWall(c.get('user'), c.get('session'))) return pinRequired(c);
  parentUse(c);
  return next();
};
