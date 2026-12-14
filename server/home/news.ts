// Kurzmeldungen zum Radio-Thema (Bereich „Musik“): Der Kompass-Rechner holt die Nachrichten-Feeds von rbb24 und tagesschau
// (höchstens alle 3 min, nur solange jemand den Nachrichtensender hört) und sucht Meldungen zum Thema, das der Sender im Stream
// mitschickt (server/home/onAir.ts). Die Feeds bleiben nur im Speicher: rbb erlaubt die Nutzung, nicht das Archivieren.
// Klappt ein Feed nicht, fehlen nur seine Meldungen – einmal je Feed und Stunde im Log.
import { pickNews, type Heard, type NewsEntry, type NewsFeed } from '../../shared/news.ts';
import type { Station } from '../../shared/home.ts';
import { normalizeFeedUrl, request } from '../net.ts';
import { decode, elements, first } from '../sync/xml.ts';
import { onAir } from './onAir.ts';

export const FEEDS = [
  { source: 'rbb24', url: 'https://www.rbb24.de/aktuell/index.xml/feed=rss.xml' },
  { source: 'tagesschau', url: 'https://www.tagesschau.de/xml/rss2/' },
] as const;

const KEEP_MS = 180_000;
const LOG_MS = 3_600_000;
const MAX_ITEMS = 60;
/** Ein Feed ist ~15–100 KB; größere Antworten (net.ts liest bis 10 MB) nicht auswerten – spart Rechenzeit beim Zerlegen */
const MAX_FEED = 1024 * 1024;

/** Text ohne HTML, Leerraum zusammengefasst, Länge begrenzt (Angaben aus fremdem Feed) */
const plain = (raw: string | undefined, max: number) => {
  const t = decode(decode((raw ?? '').slice(0, max * 8)).replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

/** RSS 2.0 → Meldungen (Überschrift, Kurztext, Zeit). Ohne Überschrift fällt eine Meldung weg. */
export function parseRss(xml: string, source: string): NewsEntry[] {
  return elements(xml, 'item')
    .slice(0, MAX_ITEMS)
    .flatMap((item) => {
      const title = plain(first(item, 'title'), 200);
      if (!title) return [];
      const at = Date.parse(plain(first(item, 'pubDate'), 64));
      return [
        { title, text: plain(first(item, 'description'), 400) || null, at: Number.isNaN(at) ? null : new Date(at).toISOString(), source },
      ];
    });
}

async function fetchFeed(raw: string): Promise<string> {
  let u = normalizeFeedUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await request(u, { headers: { Accept: 'application/rss+xml, application/xml, text/xml' } });
    if (res.location) {
      u = normalizeFeedUrl(new URL(res.location, u).toString());
      continue;
    }
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
    if (res.body.length > MAX_FEED) throw new Error('Feed ist zu groß');
    return res.body;
  }
  throw new Error('Zu viele Weiterleitungen');
}

export type Fetch = (url: string) => Promise<string>;
const cache = new Map<string, { at: number; value: Promise<NewsEntry[]> }>();
const loggedAt = new Map<string, number>();
/** je Sender: welche Meldung wann zum Radio-Thema passte (nur im Speicher, höchstens 20 Einträge) */
const heardBy = new Map<string, Heard>();

function feed(f: (typeof FEEDS)[number], get: Fetch, now: number): Promise<NewsEntry[]> {
  const hit = cache.get(f.source);
  if (hit && now - hit.at < KEEP_MS) return hit.value;
  const value = get(f.url).then(
    (xml) => parseRss(xml, f.source),
    (e: unknown) => {
      if (now - (loggedAt.get(f.source) ?? -Infinity) >= LOG_MS) {
        loggedAt.set(f.source, now);
        console.warn(
          `[home] Meldungen von ${f.source} nicht geholt: ${String((e as Error).message)
            .replace(/\s+/g, ' ')
            .slice(0, 160)}`,
        );
      }
      cache.set(f.source, { at: now - KEEP_MS + 30_000, value: Promise.resolve([]) }); // nach Fehler in 30 s wieder versuchen
      return [];
    },
  );
  cache.set(f.source, { at: now, value });
  return value;
}

/** Thema des Senders und Meldungen dazu (passende zuerst) */
export async function newsFor(s: Station, get: Fetch = fetchFeed, now = Date.now()): Promise<NewsFeed> {
  const [air, ...lists] = await Promise.all([onAir(s), ...FEEDS.map((f) => feed(f, get, now))]);
  const topic = [air.artist, air.title].filter(Boolean).join(' – ') || null;
  const { items, heard } = pickNews(topic, lists.flat(), now, heardBy.get(s.id));
  heardBy.set(s.id, heard);
  return { topic, items };
}

/** nur Tests */
export const resetNews = () => {
  cache.clear();
  loggedAt.clear();
  heardBy.clear();
};
