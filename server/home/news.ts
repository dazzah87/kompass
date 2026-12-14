// Kurzmeldungen zum Radio-Thema (Bereich „Musik“): Der Kompass-Rechner holt Meldungen von rbb24 und tagesschau
// (server/home/newsSources.ts, je Quelle höchstens alle 3 min, nur solange jemand den Nachrichtensender hört), sucht bei
// tagesschau zusätzlich nach dem Thema, das der Sender im Stream mitschickt (server/home/onAir.ts), und baut daraus die
// mitlaufende Liste (shared/news.ts). Fällt eine Quelle aus, fehlen nur ihre neuen Meldungen (ihr alter Stand ist höchstens 30 min alt);
// `updated` = jüngster geglückter Abruf – „Nicht aktuell“ erst, wenn gar keine Quelle mehr Frisches liefert (bewusst).
import { pickNews, searchWords, type Heard, type NewsEntry, type NewsFeed } from '../../shared/news.ts';
import type { Station } from '../../shared/home.ts';
import { fetchText, load, resetSources, searchUrl, SOURCES, type Fetch } from './newsSources.ts';
import { onAir } from './onAir.ts';

/** je Sender: welche Meldung wann zum Radio-Thema passte (nur im Speicher, höchstens 20 Einträge) */
const heardBy = new Map<string, Heard>();

/** Treffer der Suche nach dem Thema (eigener Zwischenspeicher je Suchbegriff, wie die anderen Quellen) */
async function search(topic: string | null, get: Fetch, now: number): Promise<NewsEntry[]> {
  const words = topic ? searchWords(topic) : [];
  if (!words.length) return [];
  return (await load({ id: 'tagesschau', kind: 'json', url: searchUrl(words) }, get, now)).items;
}

/** Thema des Senders und die mitlaufende Liste dazu */
export async function newsFor(s: Station, get: Fetch = fetchText, now = Date.now()): Promise<NewsFeed> {
  const air = await onAir(s);
  const topic = [air.artist, air.title].filter(Boolean).join(' – ') || null;
  const [found, ...lists] = await Promise.all([search(topic, get, now), ...SOURCES.map((src) => load(src, get, now))]);
  const ok = lists.map((l) => l.ok).filter((t): t is number => t !== null);
  const { items, heard } = pickNews(topic, [...found, ...lists.flatMap((l) => l.items)], now, heardBy.get(s.id), found);
  heardBy.set(s.id, heard);
  return { topic, items, updated: ok.length ? new Date(Math.max(...ok)).toISOString() : null };
}

/** nur Tests */
export const resetNews = () => {
  resetSources();
  heardBy.clear();
};
