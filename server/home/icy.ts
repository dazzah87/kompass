// „Läuft gerade“ beim Radio: Viele Sender schicken Interpret und Titel im Stream mit (ICY-Angaben, „StreamTitle“).
// Der Browser kommt da nicht heran, deshalb fragt der Kompass-Rechner: Stream kurz öffnen, bis zur ersten Angabe lesen,
// wieder schließen. Nur https, keine privaten Netze (server/net.ts); höchstens ~64 KB und 6 s je Abfrage.
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { guardedLookup, isPrivateIp, normalizeFeedUrl } from '../net.ts';
import { APP_NAME, APP_VERSION } from '../../shared/app.ts';

const MAX_BYTES = 64 * 1024;
const TIMEOUT_MS = 6_000;

/** Aus den Bytes nach dem Kopf die erste Angabe lesen: `metaint` Bytes Ton, dann 1 Byte Länge (×16), dann der Text.
 *  undefined = noch zu wenig Bytes; null = Angabe leer oder ohne StreamTitle. */
export function icyTitle(buf: Buffer, metaint: number): string | null | undefined {
  if (buf.length <= metaint) return undefined;
  const len = buf[metaint]! * 16;
  if (len === 0) return null;
  if (buf.length < metaint + 1 + len) return undefined;
  const meta = buf.subarray(metaint + 1, metaint + 1 + len).toString('utf8').replace(/\0+$/, '');
  const m = /StreamTitle='(.*?)';/s.exec(meta);
  return m ? m[1]! : null;
}

/** IP-Adressen direkt in der Adresse löst Node nicht auf (guardedLookup greift dann nicht) – hier prüfen wie in net.ts */
const privateLiteral = (u: URL) => {
  const host = u.hostname.replace(/^\[|\]$/g, '');
  return isIP(host) !== 0 && isPrivateIp(host) && process.env.ALLOW_PRIVATE_FEEDS !== '1';
};

/** `until`: eine Frist für alle Weiterleitungen zusammen */
function open(u: URL, hops: number, until: number): Promise<string | null> {
  if (privateLiteral(u)) return Promise.reject(new Error('Adresse zeigt auf ein privates Netz'));
  return new Promise((resolve, reject) => {
    const req = (u.protocol === 'https:' ? https : http).get(u, { lookup: guardedLookup as never, timeout: TIMEOUT_MS, headers: { 'Icy-MetaData': '1', 'User-Agent': `${APP_NAME}/${APP_VERSION}` } }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.destroy();
        if (hops >= 4) return reject(new Error('Zu viele Weiterleitungen'));
        try { return resolve(open(normalizeFeedUrl(new URL(res.headers.location, u).toString()), hops + 1, until)); } catch (e) { return reject(e as Error); }
      }
      const metaint = Number(res.headers['icy-metaint']);
      if (status !== 200 || !Number.isInteger(metaint) || metaint <= 0 || metaint > MAX_BYTES - 4096) { res.destroy(); return resolve(null); } // Sender schickt nichts mit
      let buf = Buffer.alloc(0);
      res.on('data', (chunk: Buffer) => {
        buf = Buffer.concat([buf, chunk]);
        const t = icyTitle(buf, metaint);
        if (t !== undefined) { res.destroy(); resolve(t); } else if (buf.length > MAX_BYTES) { res.destroy(); resolve(null); }
      });
      res.on('end', () => resolve(null));
      res.on('error', reject);
    });
    const deadline = setTimeout(() => req.destroy(Object.assign(new Error('Zeitüberschreitung'), { name: 'TimeoutError' })), Math.max(0, until - Date.now()));
    deadline.unref();
    req.on('close', () => clearTimeout(deadline));
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung')));
    req.on('error', reject);
  });
}

/** StreamTitle des Senders, null = keine Angabe. Wirft bei Netzfehlern. */
export const streamTitle = async (url: string) => open(normalizeFeedUrl(url), 0, Date.now() + TIMEOUT_MS);
