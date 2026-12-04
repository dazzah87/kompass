// Sicherer Abruf von Kalender-Links: nur https, keine privaten Netze (SSRF), Pruefung beim Verbinden (DNS-Rebinding).
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { APP_NAME, APP_VERSION, REPO_URL } from '../shared/app.ts';

const ALLOW_PRIVATE = () => process.env.ALLOW_PRIVATE_FEEDS === '1';
const MAX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const PRIVATE_MSG = 'Feed-Adresse zeigt auf ein privates Netz';

// ---------- SSRF-Schutz: Feeds duerfen nicht ins Heimnetz oder auf localhost zeigen ----------

export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
}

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
    if (!addresses.length) return callback(Object.assign(new Error(`Keine Adresse für ${hostname}`), { code: 'ENOTFOUND' }), '');
    if (!ALLOW_PRIVATE() && addresses.some((a) => isPrivateIp(a.address))) {
      return callback(Object.assign(new Error(PRIVATE_MSG), { code: 'EPRIVATE' }), '');
    }
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
}

export function normalizeFeedUrl(raw: string): URL {
  const u = new URL(raw.trim().replace(/^webcal:/i, 'https:'));
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ALLOW_PRIVATE())) {
    throw new Error('Nur https:// (oder webcal://) Adressen sind erlaubt');
  }
  return u;
}

export interface RawResponse { status: number; location?: string; etag?: string; body: string }
export interface RequestOptions { method?: string; headers?: Record<string, string>; body?: string }

/**
 * Eine HTTP-Anfrage mit Zeit- und Groessenlimit; IP-Pruefung beim Verbinden (guardedLookup).
 * Weiterleitungen werden NICHT verfolgt, sondern als `location` zurueckgegeben.
 */
export function request(u: URL, opts: RequestOptions = {}): Promise<RawResponse> {
  // IP-Adressen direkt in der URL loest Node nicht auf -> hier pruefen
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && isPrivateIp(host) && !ALLOW_PRIVATE()) return Promise.reject(new Error(PRIVATE_MSG));
  const mod = u.protocol === 'https:' ? https : http;
  const headers = { Accept: 'text/calendar, text/plain, */*', 'User-Agent': `${APP_NAME}/${APP_VERSION} (+${REPO_URL})`, ...opts.headers };
  return new Promise((resolve, reject) => {
    const req = mod.request(u, { method: opts.method ?? 'GET', lookup: guardedLookup as never, timeout: TIMEOUT_MS, headers }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        return resolve({ status, location: res.headers.location, body: '' });
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) req.destroy(new Error('Antwort ist zu groß'));
        else chunks.push(chunk);
      });
      res.on('end', () => resolve({ status, etag: res.headers.etag, body: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung beim Abruf')));
    req.on('error', reject);
    req.end(opts.body);
  });
}

export async function fetchIcs(raw: string): Promise<string> {
  let u = normalizeFeedUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await request(u);
    if (res.location) { u = normalizeFeedUrl(new URL(res.location, u).toString()); continue; }
    if (res.status < 200 || res.status >= 300) throw new Error(`Kalender-Server antwortet mit HTTP ${res.status}`);
    if (!res.body.includes('BEGIN:VCALENDAR')) throw new Error('Das ist kein gültiger iCal-Feed');
    return res.body;
  }
  throw new Error('Zu viele Weiterleitungen');
}
