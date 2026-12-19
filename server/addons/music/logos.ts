// Senderlogos: der Kompass-Rechner holt sie einmal von der Startseite des Senders und legt sie in DATA_DIR/home-logos ab
// (die Logos gehören den Sendern und stehen deshalb nicht im Repo). Nur https, keine privaten Netze (server/net.ts).
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Station } from '../../../shared/addons/music/home.ts';
import { normalizeFeedUrl, request, type RawResponse } from '../../net.ts';
import { DATA_DIR } from '../../store.ts';
import { findLogo, findManifest, manifestLogo, SHARP, type LogoPick } from './logoFind.ts';

const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }; // kein SVG (Skripte)
const MAX_BYTES = 1024 * 1024;
const KEEP_MS = 30 * 86_400_000;
const RETRY_MS = 86_400_000;
const failedAt = new Map<string, number>();
const loading = new Map<string, Promise<Logo | null>>();

export interface Logo {
  data: Buffer;
  type: string;
}
/** Unterordner „2“: Logos aus der Zeit vor der Größenwahl (oft 180 px, unscharf im Player) nicht weiterverwenden */
const dir = () => join(DATA_DIR, 'home-logos', '2');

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
  if (page.status !== 200) return null;
  const pick = (await sharper(findLogo(page.body, s.site), findManifest(page.body, s.site)))?.url;
  if (!pick) return null;
  const img = await get(pick);
  const type = (img.type ?? '').split(';')[0]!.trim().toLowerCase();
  if (img.status !== 200 || !TYPES[type] || !img.data || img.data.length > MAX_BYTES) return null;
  mkdirSync(dir(), { recursive: true });
  for (const ext of Object.values(TYPES)) if (existsSync(join(dir(), `${s.id}.${ext}`))) writeFileSync(join(dir(), `${s.id}.${ext}`), ''); // alte Endung leeren
  writeFileSync(join(dir(), `${s.id}.${TYPES[type]}`), img.data);
  return { data: img.data, type };
}

/** Zu kleines Logo ⇒ im Manifest nach einem größeren sehen; klappt das nicht, bleibt es beim kleinen */
async function sharper(found: LogoPick | null, manifest: string | null): Promise<LogoPick | null> {
  if ((found?.size ?? 0) >= SHARP || !manifest) return found;
  try {
    const res = await get(manifest);
    const m = res.status === 200 && res.body.length < 100_000 ? manifestLogo(JSON.parse(res.body) as unknown, manifest) : null;
    return m && m.size > (found?.size ?? 0) ? m : found;
  } catch (e) {
    console.warn(`[home] Manifest ${manifest} nicht lesbar: ${(e as Error).message}`);
    return found;
  }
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
      .catch((e: unknown) => {
        console.warn(`[home] Logo ${s.id} nicht geladen: ${(e as Error).message}`);
        return null;
      })
      .then((l) => {
        if (!l) failedAt.set(s.id, Date.now());
        return l;
      })
      .finally(() => loading.delete(s.id));
    loading.set(s.id, p);
  }
  return (await p) ?? c?.logo ?? null;
}
