// Passwoerter: scrypt (Node-Bordmittel), Regeln fuer Passwort und Benutzername.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const SCRYPT = { N: 32768, r: 8, p: 1 };
function derive(pw: string, salt: Buffer, o = SCRYPT): Promise<Buffer> {
  return new Promise((res, rej) =>
    scrypt(pw.normalize('NFKC'), salt, 64, { ...o, maxmem: 128 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(pw, salt);
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, N, r, p, s, h] = stored.split('$');
  if (alg !== 'scrypt' || !N || !r || !p || !s || !h) return false; // unvollstaendig/kaputt ⇒ nie gueltig
  const key = await derive(pw, Buffer.from(s, 'base64'), { N: +N, r: +r, p: +p });
  const want = Buffer.from(h, 'base64');
  return want.length === key.length && timingSafeEqual(want, key);
}

/** Damit "Benutzer gibt es nicht" genauso lange dauert wie "Passwort falsch". */
export let dummyHash = '';
void hashPassword(randomBytes(12).toString('hex')).then((h) => { dummyHash = h; });

export function passwordProblem(pw: unknown): string | null {
  if (typeof pw !== 'string' || pw.length < 10) return 'Passwort muss mindestens 10 Zeichen haben';
  if (pw.length > 200) return 'Passwort ist zu lang';
  return null;
}

export const validUsername = (u: unknown): u is string => typeof u === 'string' && /^[a-z0-9._-]{3,32}$/.test(u);
