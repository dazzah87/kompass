// „Läuft gerade“ je Sender, 20 s zwischengespeichert: mehrere Geräte lösen nur eine Abfrage aus.
// Erst die „Läuft gerade“-Seite des Senders (falls er eine hat, z. B. radioeins – im Stream steht das Lied dort nicht zuverlässig),
// sonst bzw. wenn sie nichts nennt, die Angaben im Stream (icy.ts).
// Klappt eine Abfrage nicht, zählt das als „nichts bekannt“ (der Ton läuft im Browser davon unabhängig) – einmal je Sender
// und Stunde im Log, damit eine Störung sichtbar ist, ohne das Log zu fluten.
import { NOTHING_ON_AIR, parseNowPage, parseOnAir, type OnAir, type Station } from '../../shared/home.ts';
import { normalizeFeedUrl, request } from '../net.ts';
import { streamTitle } from './icy.ts';

const KEEP_MS = 20_000;
const LOG_MS = 3_600_000;
const cache = new Map<string, { at: number; value: Promise<OnAir> }>();
const loggedAt = new Map<string, number>();

/** „Läuft gerade“-Seite holen (https, keine privaten Netze, Zeitlimit in net.ts) */
async function readPage(url: string): Promise<string | null> {
  const res = await request(normalizeFeedUrl(url), { headers: { Accept: 'text/html' } });
  return res.status === 200 ? res.body : null;
}

export function onAir(
  s: Station,
  read: (url: string) => Promise<string | null> = streamTitle,
  now = Date.now(),
  page = readPage,
): Promise<OnAir> {
  const hit = cache.get(s.id);
  if (hit && now - hit.at < KEEP_MS) return hit.value;
  const failed = (what: string) => (e: unknown) => {
    if (now - (loggedAt.get(s.id) ?? -Infinity) >= LOG_MS) {
      loggedAt.set(s.id, now);
      console.warn(
        `[home] ${what} von ${s.id} nicht gelesen: ${String((e as Error).message)
          .replace(/\s+/g, ' ')
          .slice(0, 160)}`,
      );
    }
    return NOTHING_ON_AIR;
  };
  const fromPage =
    'playlist' in s
      ? page(s.playlist).then((h) => (h ? parseNowPage(h) : NOTHING_ON_AIR), failed('Titelseite'))
      : Promise.resolve(NOTHING_ON_AIR);
  const value = fromPage.then((p) => (p.title ? p : read(s.stream).then((t) => parseOnAir(t, s), failed('Titel'))));
  cache.set(s.id, { at: now, value });
  return value;
}

/** nur Tests */
export const resetOnAir = () => {
  cache.clear();
  loggedAt.clear();
};
