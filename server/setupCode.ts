// Ersteinrichtung: Einmal-Code für das erste Admin-Konto.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Context } from 'hono';
import { getDb } from './store.ts';
import { setupThrottle } from './throttle.ts';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne 0/O, 1/I
const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Einmal-Code (80 Bit, z. B. "K7QF-3MZP-…") fuer das erste Admin-Konto. Steht nur im Server-Log. */
export const setupCode = [...randomBytes(16)]
  .map((b) => ALPHABET[b % 32])
  .join('')
  .replace(/(.{4})(?!$)/g, '$1-');
export const setupRequired = () => getDb().users.length === 0;

/** Prueft den Einrichtungscode mit Bremse je Gerät (IP). Kein gemeinsamer Zähler: sonst könnte jeder im Netz
 *  die Einrichtung für den Besitzer dauerhaft sperren. Raten ist bei 80 Bit ohnehin aussichtslos. */
export function checkSetupCode(c: Context, input: string): { ok: true } | { ok: false; retryAfter?: number } {
  const wait = setupThrottle.wait(c);
  if (wait > 0) return { ok: false, retryAfter: Math.ceil(wait / 1000) };
  const a = Buffer.from(normalizeCode(input));
  const b = Buffer.from(normalizeCode(setupCode));
  if (a.length === b.length && timingSafeEqual(a, b)) return { ok: true };
  setupThrottle.fail(c);
  return { ok: false };
}
