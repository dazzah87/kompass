// „Läuft gerade“ beim Radio: Viele Sender schicken Interpret und Titel im Stream mit (ICY-Angaben, „StreamTitle“).
// Der Browser kommt da nicht heran, deshalb fragt der Kompass-Rechner: Stream kurz öffnen, bis zur ersten Angabe lesen,
// wieder schließen. Nur https, keine privaten Netze (server/net.ts); höchstens ~160 KB und 8 s je Abfrage.
// Viele Sender (z. B. hinter Verteilern) schicken zuerst leere Angaben und den Titel erst ein paar Sekunden später –
// deshalb über mehrere Angaben hinweg lesen, bis eine einen Titel hat.
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { guardedLookup, isPrivateIp, normalizeFeedUrl } from '../../net.ts';
import { APP_NAME, APP_VERSION } from '../../../shared/app.ts';

const MAX_BYTES = 160 * 1024;
const TIMEOUT_MS = 8_000;
/** true = diese Angabe ist kein Titel (z. B. „JAM FM Berlin“), weiterlesen */
export type Skip = (title: string) => boolean;

/** Angaben sind meist UTF-8, manche Sender schicken aber Latin-1 („Ärzte“ wäre sonst „�rzte“): kein gültiges UTF-8 ⇒ Latin-1 */
export const metaText = (b: Buffer) => {
  const t = b.toString('utf8');
  return t.includes('\uFFFD') ? b.toString('latin1') : t;
};

/** Aus den Bytes nach dem Kopf den ersten Titel lesen: je `metaint` Bytes Ton, dann 1 Byte Länge (×16), dann der Text.
 *  Leere Angaben, solche ohne StreamTitle und solche, die `skip` verwirft (z. B. nur der Sendername), werden übersprungen.
 *  undefined = noch kein Titel (weiterlesen). */
export function icyTitle(buf: Buffer, metaint: number, skip: Skip = () => false): string | undefined {
  for (let at = metaint; at < buf.length;) {
    const len = buf[at]! * 16;
    if (buf.length < at + 1 + len) return undefined;
    const meta = metaText(buf.subarray(at + 1, at + 1 + len)).replace(/\0+$/, '');
    const m = /StreamTitle='(.*?)';/s.exec(meta);
    if (m && m[1]!.trim() && !skip(m[1]!)) return m[1]!;
    at += 1 + len + metaint;
  }
  return undefined;
}

/** IP-Adressen direkt in der Adresse löst Node nicht auf (guardedLookup greift dann nicht) – hier prüfen wie in net.ts */
const privateLiteral = (u: URL) => {
  const host = u.hostname.replace(/^\[|\]$/g, '');
  return isIP(host) !== 0 && isPrivateIp(host) && process.env.ALLOW_PRIVATE_FEEDS !== '1';
};

/** `until`: eine Frist für alle Weiterleitungen zusammen */
function open(u: URL, hops: number, until: number, skip: Skip): Promise<string | null> {
  if (privateLiteral(u)) return Promise.reject(new Error('Adresse zeigt auf ein privates Netz'));
  return new Promise((resolve, reject) => {
    let stopQuietly: (() => void) | null = null;
    const req = (u.protocol === 'https:' ? https : http).get(
      u,
      {
        lookup: guardedLookup as never,
        timeout: TIMEOUT_MS,
        // Manche Stream-Server (z. B. JAM FM) beenden Kopfzeilen nur mit \n statt \r\n – Node lehnt das sonst ab
        // („Missing expected CR after response line“). Nur hier, nur lesend, nur für die festen Sender-Streams.
        insecureHTTPParser: true,
        headers: { 'Icy-MetaData': '1', 'User-Agent': `${APP_NAME}/${APP_VERSION}` },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.destroy();
          if (hops >= 4) return reject(new Error('Zu viele Weiterleitungen'));
          try {
            return resolve(open(normalizeFeedUrl(new URL(res.headers.location, u).toString()), hops + 1, until, skip));
          } catch (e) {
            return reject(e as Error);
          }
        }
        const metaint = Number(res.headers['icy-metaint']);
        if (status !== 200 || !Number.isInteger(metaint) || metaint <= 0 || metaint > MAX_BYTES - 4096) {
          res.destroy();
          return resolve(null);
        } // Sender schickt nichts mit
        let buf = Buffer.alloc(0);
        stopQuietly = () => {
          res.destroy();
          resolve(null);
        }; // Ton kommt, nur kein Titel ⇒ „nichts bekannt“, kein Fehler
        res.on('data', (chunk: Buffer) => {
          buf = Buffer.concat([buf, chunk]);
          const t = icyTitle(buf, metaint, skip);
          if (t !== undefined) {
            res.destroy();
            resolve(t);
          } else if (buf.length > MAX_BYTES) {
            res.destroy();
            resolve(null);
          }
        });
        res.on('end', () => resolve(null));
        res.on('error', reject);
      },
    );
    const deadline = setTimeout(
      () => (stopQuietly ? stopQuietly() : req.destroy(Object.assign(new Error('Zeitüberschreitung'), { name: 'TimeoutError' }))),
      Math.max(0, until - Date.now()),
    );
    deadline.unref();
    req.on('close', () => clearTimeout(deadline));
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung')));
    req.on('error', reject);
  });
}

/** StreamTitle des Senders, null = keine Angabe. Wirft bei Netzfehlern. */
export const streamTitle = async (url: string, skip: Skip = () => false, ms = TIMEOUT_MS) =>
  open(normalizeFeedUrl(url), 0, Date.now() + ms, skip);
