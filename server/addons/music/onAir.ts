// „Läuft gerade“ je Sender, 20 s zwischengespeichert: mehrere Geräte lösen nur eine Abfrage aus.
// Erst die „Läuft gerade“-Seite bzw. Startseite des Senders (falls eingetragen, z. B. radioeins, rs2 – im Stream steht das Lied dort nicht zuverlässig),
// sonst bzw. wenn sie nichts nennt, die Angaben im Stream (icy.ts).
// Klappt eine Abfrage nicht, zählt das als „nichts bekannt“ (der Ton läuft im Browser davon unabhängig) – einmal je Sender
// und Stunde im Log, damit eine Störung sichtbar ist, ohne das Log zu fluten.
import { NOTHING_ON_AIR, parseLiveText, parseNowPage, parseOnAir, type OnAir, type Station } from '../../../shared/addons/music/home.ts';
import { normalizeFeedUrl, request } from '../../net.ts';
import { streamTitle, type Skip } from './icy.ts';

const KEEP_MS = 20_000;
const LOG_MS = 3_600_000;
const cache = new Map<string, { at: number; value: Promise<OnAir> }>();
const loggedAt = new Map<string, number>();

/** „Läuft gerade“-Seite holen (https, keine privaten Netze, Zeitlimit in net.ts); Weiterleitungen folgen, Zwischenspeicher
 *  unterwegs umgehen (sonst zeigt ein Verteiler minutenlang das alte Lied). Kein 200 ⇒ Fehler mit Status (fürs Protokoll). */
export async function readPage(url: string, now = Date.now()): Promise<string> {
  let u = normalizeFeedUrl(url);
  u.searchParams.set('_', String(Math.floor(now / 10_000)));
  for (let hop = 0; hop < 4; hop++) {
    const res = await request(u, { headers: { Accept: 'text/html, */*;q=0.5' } });
    if (!res.location) {
      if (res.status !== 200) throw new Error(`Status ${res.status}`);
      return res.body;
    }
    u = normalizeFeedUrl(new URL(res.location, u).toString());
  }
  throw new Error('Zu viele Weiterleitungen');
}

export function onAir(
  s: Station,
  read: (url: string, skip: Skip) => Promise<string | null> = streamTitle,
  now = Date.now(),
  page: (url: string) => Promise<string | null> = readPage,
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
      : 'live' in s
        ? page(s.live.url).then((h) => (h ? parseLiveText(h, s.live) : NOTHING_ON_AIR), failed('Startseite'))
        : Promise.resolve(NOTHING_ON_AIR);
  const value = fromPage.then((p) =>
    p.title ? p : read(s.stream, (t) => !parseOnAir(t, s).title).then((t) => parseOnAir(t, s), failed('Titel')),
  );
  cache.set(s.id, { at: now, value });
  return value;
}

/** nur Tests */
export const resetOnAir = () => {
  cache.clear();
  loggedAt.clear();
};
