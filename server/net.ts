// Sicherer Abruf von Kalender-Links: nur https, keine privaten Netze (SSRF), Pruefung beim Verbinden (DNS-Rebinding).
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { APP_NAME, APP_VERSION, REPO_URL } from '../shared/app.ts';
import { isPrivateIp } from './ip.ts';

export { isPrivateIp };

const ALLOW_PRIVATE = () => process.env.ALLOW_PRIVATE_FEEDS === '1';
const MAX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
/** Gesamtdauer einer Anfrage: auch ein Server, der Byte für Byte tröpfelt, wird abgebrochen */
const DEADLINE_MS = 30_000;
const PRIVATE_MSG = 'Feed-Adresse zeigt auf ein privates Netz';

// ---------- SSRF-Schutz: Feeds duerfen nicht ins Heimnetz oder auf localhost zeigen (Pruefung: ip.ts) ----------

/**
 * DNS-Aufloesung MIT Pruefung, direkt beim Verbindungsaufbau. Dadurch kann ein Angreifer die Adresse nicht
 * zwischen Pruefung und Abruf austauschen (DNS-Rebinding). Wird von node:http(s) als `lookup` genutzt.
 */
export function guardedLookup(
  hostname: string,
  options: { all?: boolean; family?: number },
  callback: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void,
) {
  dnsLookup(hostname, { family: options.family ?? 0, all: true }, (err, addresses) => {
    if (err) return callback(err, '');
    const [first] = addresses;
    if (!first) return callback(Object.assign(new Error(`Keine Adresse für ${hostname}`), { code: 'ENOTFOUND' }), '');
    if (!ALLOW_PRIVATE() && addresses.some((a) => isPrivateIp(a.address))) {
      return callback(Object.assign(new Error(PRIVATE_MSG), { code: 'EPRIVATE' }), '');
    }
    if (options.all) callback(null, addresses);
    else callback(null, first.address, first.family);
  });
}

export function normalizeFeedUrl(raw: string): URL {
  const u = new URL(raw.trim().replace(/^webcal:/i, 'https:'));
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ALLOW_PRIVATE())) {
    throw new Error('Nur https:// (oder webcal://) Adressen sind erlaubt');
  }
  return u;
}

/** data = Rohbytes (z. B. Kartenbilder); body = dieselben Bytes als Text */
export interface RawResponse {
  status: number;
  location?: string;
  etag?: string;
  body: string;
  data?: Buffer;
  type?: string;
}
export interface RequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  /** Gesamtdauer (Tests) */ deadlineMs?: number;
}

/**
 * Eine HTTP-Anfrage mit Zeit- und Groessenlimit; IP-Pruefung beim Verbinden (guardedLookup).
 * Weiterleitungen werden NICHT verfolgt, sondern als `location` zurueckgegeben.
 */
/** Wie bei fetch (AbortSignal.timeout): name „TimeoutError“ – so erkennt der Sync einen Netzfehler (sync/adapter.ts) */
const timeoutError = () => Object.assign(new Error('Zeitüberschreitung beim Abruf'), { name: 'TimeoutError' });

export function request(u: URL, opts: RequestOptions = {}): Promise<RawResponse> {
  // IP-Adressen direkt in der URL loest Node nicht auf -> hier pruefen
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && isPrivateIp(host) && !ALLOW_PRIVATE()) return Promise.reject(new Error(PRIVATE_MSG));
  const mod = u.protocol === 'https:' ? https : http;
  const headers = { Accept: 'text/calendar, text/plain, */*', 'User-Agent': `${APP_NAME}/${APP_VERSION} (+${REPO_URL})`, ...opts.headers };
  return new Promise<RawResponse>((resolve, reject) => {
    const req = mod.request(u, { method: opts.method ?? 'GET', lookup: guardedLookup as never, timeout: TIMEOUT_MS, headers }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        clearTimeout(deadline);
        return resolve({ status, location: res.headers.location, body: '' });
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) req.destroy(new Error('Antwort ist zu groß'));
        else chunks.push(chunk);
      });
      res.on('end', () => {
        clearTimeout(deadline);
        const data = Buffer.concat(chunks);
        resolve({ status, etag: res.headers.etag, body: data.toString('utf8'), data, type: res.headers['content-type'] });
      });
      res.on('error', (e) => {
        clearTimeout(deadline);
        reject(e);
      });
    });
    const deadline = setTimeout(() => req.destroy(timeoutError()), opts.deadlineMs ?? DEADLINE_MS);
    deadline.unref();
    req.on('timeout', () => req.destroy(timeoutError()));
    req.on('error', (e) => {
      clearTimeout(deadline);
      reject(e);
    });
    req.end(opts.body);
  });
}

export async function fetchIcs(raw: string): Promise<string> {
  let u = normalizeFeedUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await request(u);
    if (res.location) {
      u = normalizeFeedUrl(new URL(res.location, u).toString());
      continue;
    }
    // status: Grund für den Hinweis (server/errorKind.ts), ohne ihn aus dem Text zu lesen
    if (res.status < 200 || res.status >= 300)
      throw Object.assign(new Error(`Kalender-Server antwortet mit HTTP ${res.status}`), { status: res.status });
    if (!res.body.includes('BEGIN:VCALENDAR')) throw new Error('Das ist kein gültiger iCal-Feed');
    return res.body;
  }
  throw new Error('Zu viele Weiterleitungen');
}
