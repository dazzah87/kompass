import type { Context } from 'hono';
import { requireRole } from '../auth.js';
import { getDb } from '../store.js';

export const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
export const isDateKey = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
export const bad = (c: Context, msg: string) => c.json({ error: msg }, 400);
export const notFound = (c: Context) => c.json({ error: 'nicht gefunden' }, 404);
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
