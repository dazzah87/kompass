// Senderlogos: der Kompass-Rechner holt sie einmal von der Startseite des Senders und legt sie in DATA_DIR/home-logos ab
// (die Logos gehören den Sendern und stehen deshalb nicht im Repo). Nur https, keine privaten Netze (server/net.ts).
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Station } from '../../shared/home.ts';
import { normalizeFeedUrl, request, type RawResponse } from '../net.ts';
import { DATA_DIR } from '../store.ts';
import { findLogo } from './logoFind.ts';

const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }; // kein SVG (Skripte)
const MAX_BYTES = 1024 * 1024;
const KEEP_MS = 30 * 86_400_000;
const RETRY_MS = 86_400_000;
const failedAt = new Map<string, number>();
const loading = new Map<string, Promise<Logo | null>>();

export interface Logo { data: Buffer; type: string }
const dir = () => join(DATA_DIR, 'home-logos');

async function get(url: string): Promise<RawResponse> {
  let u = normalizeFeedUrl(url);
  for (let hop = 0; hop < 4; hop++) {
    const res = await request(u, { headers: { Accept: 'text/html, image/*;q=0.9, */*;q=0.5' } });
    if (!res.location) return res;
    u = normalizeFeedUrl(new URL(res.location, u).toString());
  }
  throw new Error('Zu viele Weiterleitungen');
}

async function download(s: Station): Promise<Logo | null> {
  const page = await get(s.site);
  const src = page.status === 200 ? findLogo(page.body, s.site) : null;
  if (!src) return null;
  const img = await get(src);
  const type = (img.type ?? '').split(';')[0]!.trim().toLowerCase();
  if (img.status !== 200 || !TYPES[type] || !img.data || img.data.length > MAX_BYTES) return null;
  mkdirSync(dir(), { recursive: true });
  for (const ext of Object.values(TYPES)) if (existsSync(join(dir(), `${s.id}.${ext}`))) writeFileSync(join(dir(), `${s.id}.${ext}`), ''); // alte Endung leeren
  writeFileSync(join(dir(), `${s.id}.${TYPES[type]}`), img.data);
  return { data: img.data, type };
}

function cached(s: Station): { logo: Logo; fresh: boolean } | null {
  for (const [type, ext] of Object.entries(TYPES)) {
    const f = join(dir(), `${s.id}.${ext}`);
    if (!existsSync(f) || !statSync(f).size) continue;
    return { logo: { data: readFileSync(f), type }, fresh: Date.now() - statSync(f).mtimeMs < KEEP_MS };
  }
  return null;
}

/** Logo aus dem Zwischenspeicher; fehlt es oder ist es alt, einmal neu holen (Fehlschlag: erst am nächsten Tag wieder) */
export async function stationLogo(s: Station): Promise<Logo | null> {
  const c = cached(s);
  if (c?.fresh || Date.now() - (failedAt.get(s.id) ?? 0) < RETRY_MS) return c?.logo ?? null;
  let p = loading.get(s.id);
  if (!p) {
    p = download(s)
      .catch((e: unknown) => { console.warn(`[home] Logo ${s.id} nicht geladen: ${(e as Error).message}`); return null; })
      .then((l) => { if (!l) failedAt.set(s.id, Date.now()); return l; })
      .finally(() => loading.delete(s.id));
    loading.set(s.id, p);
  }
  return (await p) ?? c?.logo ?? null;
}
