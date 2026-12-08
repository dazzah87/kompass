// Passwoerter und Eltern-PIN: scrypt (Node-Bordmittel) nach OWASP (Password Storage Cheat Sheet: N=2^17, r=8, p=1),
// Regeln fuer Passwort und Benutzername. Aeltere, schwaechere Hashes bleiben gueltig und werden beim naechsten
// erfolgreichen Login bzw. Entsperren still neu berechnet (needsRehash).
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

type Cost = { N: number; r: number; p: number };
const OWASP: Cost = { N: 2 ** 17, r: 8, p: 1 };
let SCRYPT: Cost = OWASP;
/** Nur für Tests (server/test-setup.ts): kleinere Werte, damit hunderte Logins in Tests nicht Minuten dauern.
 *  Ohne Argument wieder die echten Werte. */
export const setHashTestCost = (c: Cost | null = null) => {
  if (process.env.NODE_ENV !== 'test') throw new Error('Nur in Tests');
  SCRYPT = c ?? OWASP; dummy = null;
};
/** Obergrenze beim Pruefen: ein manipulierter Hash soll den Server nicht mit Riesenwerten lahmlegen */
const MAX = { N: 2 ** 18, r: 16, p: 4 };
/** Hoechstens so viele Berechnungen gleichzeitig (je 128 MiB) – viele Login-Versuche auf einmal stauen sich,
 *  statt Speicher und Rechen-Threads (auch fuer Dateien) zu belegen. Gilt auch fuer den Schluessel der
 *  Zweitsicherung (server/offsite.ts), damit Sicherung und Logins zusammen nicht mehr als PARALLEL belegen. */
const PARALLEL = 2;
let running = 0;
const waiting: (() => void)[] = [];
/** Für Tests: laufende und wartende Berechnungen */
export const hashQueue = () => ({ running, waiting: waiting.length });
export async function limited<T>(job: () => Promise<T>): Promise<T> {
  if (running >= PARALLEL) await new Promise<void>((go) => waiting.push(go));
  running++;
  try { return await job(); } finally { running--; waiting.shift()?.(); }
}

function derive(pw: string, salt: Buffer, o: Cost): Promise<Buffer> {
  const maxmem = 2 * 128 * o.N * o.r + 1024 * 1024; // scrypt braucht ~128·N·r Byte
  return limited(() => new Promise((res, rej) =>
    scrypt(pw.normalize('NFKC'), salt, 64, { ...o, maxmem }, (e, k) => (e ? rej(e) : res(k)))));
}

function parse(stored: string): (Cost & { salt: Buffer; hash: Buffer }) | null {
  const [alg, N, r, p, s, h, extra] = stored.split('$');
  if (alg !== 'scrypt' || !s || !h || extra !== undefined) return null; // unvollstaendig/kaputt ⇒ nie gueltig
  const cost = { N: Number(N), r: Number(r), p: Number(p) };
  const ok = Number.isInteger(cost.N) && cost.N >= 2 && (cost.N & (cost.N - 1)) === 0 && cost.N <= MAX.N
    && Number.isInteger(cost.r) && cost.r >= 1 && cost.r <= MAX.r && Number.isInteger(cost.p) && cost.p >= 1 && cost.p <= MAX.p;
  return ok ? { ...cost, salt: Buffer.from(s, 'base64'), hash: Buffer.from(h, 'base64') } : null;
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(pw, salt, SCRYPT);
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const h = parse(stored);
  if (!h || h.hash.length === 0) return false;
  const key = await derive(pw, h.salt, h);
  return h.hash.length === key.length && timingSafeEqual(h.hash, key);
}

/** Schwaecher als heute empfohlen? Dann nach erfolgreicher Pruefung neu hashen (Klartext ist nur dann bekannt). */
export function needsRehash(stored: string): boolean {
  const h = parse(stored);
  return !h || h.N < SCRYPT.N || h.r < SCRYPT.r || h.p < SCRYPT.p || h.salt.length < 16;
}

/** Damit "Benutzer gibt es nicht" genauso lange dauert wie "Passwort falsch" (einmal berechnet; der Server
 *  stoesst das beim Start an, damit schon der erste Versuch nicht doppelt so lange dauert). */
let dummy: Promise<string> | null = null;
export const dummyHash = () => (dummy ??= hashPassword(randomBytes(12).toString('hex')));

export function passwordProblem(pw: unknown): string | null {
  if (typeof pw !== 'string' || pw.length < 10) return 'Passwort muss mindestens 10 Zeichen haben';
  if (pw.length > 200) return 'Passwort ist zu lang';
  return null;
}

export const validUsername = (u: unknown): u is string => typeof u === 'string' && /^[a-z0-9._-]{3,32}$/.test(u);
