// Gemeinsame Helfer fuer Routen: Eingaben bereinigen, Fehlerantworten, Rollen-Waechter.
import type { Context } from 'hono';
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const body = async (c: Context): Promise<Record<string, any>> => {
  const b = await c.req.json().catch(() => null);
  return b && typeof b === 'object' && !Array.isArray(b) ? b : {};
};
