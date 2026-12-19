// Gemeinsame scrypt-Ableitung für Passwörter/PIN (server/passwords.ts) und den Schlüssel der Zweitsicherung (server/offsite.ts):
// Speichergrenze passend zu den Werten und höchstens PARALLEL Berechnungen gleichzeitig – über beide hinweg.
import { scrypt, scryptSync, type BinaryLike } from 'node:crypto';

export type Cost = { N: number; r: number; p: number };

/** scrypt braucht ~128·N·r Byte – doppelt plus Puffer erlauben, sonst bricht Node bei hohen Werten ab */
const opts = (c: Cost) => ({ ...c, maxmem: 2 * 128 * c.N * c.r + 1024 * 1024 });

/** Höchstens so viele Berechnungen gleichzeitig (je 128 MiB) – viele Login-Versuche auf einmal stauen sich,
 *  statt Speicher und Rechen-Threads (auch für Dateien) zu belegen */
const PARALLEL = 2;
let running = 0;
const waiting: (() => void)[] = [];
/** Für Tests: laufende und wartende Berechnungen */
export const kdfQueue = () => ({ running, waiting: waiting.length });
async function limited<T>(job: () => Promise<T>): Promise<T> {
  if (running >= PARALLEL) await new Promise<void>((go) => waiting.push(go));
  running++;
  try {
    return await job();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

/** Schlüssel im Hintergrund ableiten (Server bleibt ansprechbar), mit gemeinsamer Grenze */
export const scryptAsync = (secret: BinaryLike, salt: Buffer, keylen: number, c: Cost) =>
  limited(() => new Promise<Buffer>((ok, fail) => scrypt(secret, salt, keylen, opts(c), (e, k) => (e ? fail(e) : ok(k)))));

/** Blockierend, ohne Grenze: nur fürs Wiederherstellen (npm run restore, eigener Prozess bei gestopptem Dienst) */
export const scryptBlocking = (secret: BinaryLike, salt: Buffer, keylen: number, c: Cost) => scryptSync(secret, salt, keylen, opts(c));
