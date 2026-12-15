// „Kurz gemeldet“ (Bereich „Musik“): Protokoll dessen, was beim Nachrichtensender gerade gesprochen wurde. Kompass hört mit
// (server/home/listen.ts, Spracherkennung auf dem Server), macht aus dem Gehörten Stichwörter (shared/heard.ts) und sucht
// dazu bei tagesschau und in den Meldungen von rbb24/tagesschau die passende Meldung (server/home/newsSources.ts).
// Neueste Themen oben, höchstens 20; alles nur im Speicher (rbb erlaubt die Nutzung, nicht das Archivieren).
// Ein Thema ohne Treffer wird weiter gesucht – Meldungen erscheinen oft erst nach dem Beitrag – und fällt nach 3 min heraus.
// Hört Kompass nicht mit (nicht eingerichtet, gestört), kommt nichts Neues dazu; die Karte zeigt den Grund (`ear`).
import { matchTopic, searchWords, type NewsEntry, type NewsFeed, type TopicEntry } from '../../shared/news.ts';
import type { Station } from '../../shared/home.ts';
import { dropUnmatched, heardTopic, logHeard } from '../../shared/heard.ts';
import { hearing } from './listen.ts';
import { fetchText, load, resetSources, searchUrl, SOURCES, type Fetch } from './newsSources.ts';

const RETRY_MS = 15 * 60_000;
const HEARD_KEEP_MS = 3 * 60_000;
/** je Sender: Protokoll der Themen (neuestes oben) */
const logBy = new Map<string, TopicEntry[]>();

async function search(topic: string, get: Fetch, now: number): Promise<NewsEntry[]> {
  const words = searchWords(topic);
  return words.length ? (await load({ id: 'tagesschau', kind: 'json', url: searchUrl(words) }, get, now)).items : [];
}

/** Protokoll des Senders, mit dem Thema von jetzt fortgeschrieben; `current` = das oberste läuft noch */
export async function newsFor(s: Station, get: Fetch = fetchText, now = Date.now()): Promise<NewsFeed> {
  const ear = hearing(s, now);
  const topic = ear.live && ear.text ? heardTopic(ear.text) : null;
  let log = logBy.get(s.id) ?? [];
  if (topic) log = logHeard(log, topic, now);
  log = dropUnmatched(log, now, HEARD_KEEP_MS);
  // gesucht wird für das laufende Thema und für frische ohne Treffer (jede Suche hat ihren eigenen 3-min-Speicher)
  const open = log.filter((e, i) => (i === 0 && topic) || (!e.items.length && now - Date.parse(e.at) <= RETRY_MS));
  const lists = await Promise.all(SOURCES.map((src) => load(src, get, now)));
  const others = lists.flatMap((l) => l.items);
  const found = await Promise.all(open.map((e) => search(e.topic, get, now)));
  const fresh = new Map(open.map((e, i) => [e, matchTopic(e.topic, found[i]!, others, now)]));
  log = log.map((e) => {
    const items = fresh.get(e);
    return items && items.length ? { ...e, items } : e;
  });
  logBy.set(s.id, log);
  const ok = lists.map((l) => l.ok).filter((t): t is number => t !== null);
  const current = !!topic && !!log[0];
  const updated = ok.length ? new Date(Math.max(...ok)).toISOString() : null;
  return { entries: log, current, updated, ear: ear.state };
}

/** nur Tests */
export const resetNews = () => {
  resetSources();
  logBy.clear();
};
