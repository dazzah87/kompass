// Quellen für „Kurz gemeldet“ (Bereich „Musik“): rbb24 (RSS), tagesschau (RSS und die öffentliche App-Schnittstelle
// tagesschau.de/api2u, beschrieben unter https://github.com/bundesAPI/tagesschau-api). Jede Quelle für sich: kurze Zeitgrenze,
// eigener Zwischenspeicher, und klappt ein Abruf nicht, bleibt ihr letzter guter Stand (höchstens 30 min) stehen.
// Alles nur im Speicher: rbb erlaubt die Nutzung, nicht das Archivieren.
import type { NewsEntry } from '../../../shared/addons/news/news.ts';
import { normalizeFeedUrl, request } from '../../net.ts';
import { decode, elements, first } from '../../sync/xml.ts';
import { messageOf } from '../../errorKind.ts';

const TS = 'https://www.tagesschau.de/api2u';
export const SOURCES = [
  { id: 'rbb24', kind: 'rss', url: 'https://www.rbb24.de/aktuell/index.xml/feed=rss.xml' },
  { id: 'tagesschau', kind: 'rss', url: 'https://www.tagesschau.de/xml/rss2/' },
  { id: 'tagesschau', kind: 'json', url: `${TS}/news/` }, // neueste Meldungen bundesweit
  { id: 'tagesschau', kind: 'json', url: `${TS}/news/?regions=3,4` }, // Berlin und Brandenburg
  // je Ressort: die neuesten Meldungen bundesweit reichen nicht (Mitschrift 17.12.: Grippewelle und Wehrdienst liefen im
  // Radio, standen aber in keiner der Listen oben)
  ...(['inland', 'ausland', 'wirtschaft', 'sport', 'wissen'] as const).map(
    (r) => ({ id: 'tagesschau', kind: 'json', url: `${TS}/news/?ressort=${r}` }) as const,
  ),
] as const;
export type Source = (typeof SOURCES)[number] | { id: string; kind: 'json' | 'rss'; url: string };
/** Suche bei tagesschau nach dem Thema, das gerade im Radio läuft */
export const searchUrl = (words: string[]) => `${TS}/search/?searchText=${encodeURIComponent(words.join(' '))}&pageSize=10`;

const KEEP_MS = 180_000;
const RETRY_MS = 30_000;
const STALE_MS = 30 * 60_000;
const LOG_MS = 3_600_000;
const DEADLINE_MS = 8_000;
const MAX_ITEMS = 60;
/** Ein Feed ist ~15–300 KB; größere Antworten (net.ts liest bis 10 MB) nicht auswerten – spart Rechenzeit beim Zerlegen */
const MAX_BODY = 2 * 1024 * 1024;

/** Text ohne HTML, Leerraum zusammengefasst, Länge begrenzt (Angaben aus fremder Quelle) */
export const plain = (raw: unknown, max: number) => {
  const t = decode(decode(typeof raw === 'string' ? raw.slice(0, max * 8) : '').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};
const iso = (raw: unknown) => {
  const at = Date.parse(plain(raw, 64));
  return Number.isNaN(at) ? null : new Date(at).toISOString();
};
const entry = (source: string, title: unknown, text: unknown, at: unknown): NewsEntry[] => {
  const t = plain(title, 200);
  return t ? [{ title: t, text: plain(text, 400) || null, at: iso(at), source }] : [];
};

/** RSS 2.0 → Meldungen (Überschrift, Kurztext, Zeit). Ohne Überschrift fällt eine Meldung weg. */
export function parseRss(xml: string, source: string): NewsEntry[] {
  return elements(xml, 'item')
    .slice(0, MAX_ITEMS)
    .flatMap((item) => entry(source, first(item, 'title'), first(item, 'description'), first(item, 'pubDate')));
}

/** tagesschau-Schnittstelle (news, regional, searchResults) → Meldungen. Unbekannter Aufbau ⇒ keine Meldungen. */
export function parseTagesschau(json: string, source: string): NewsEntry[] {
  const data: unknown = JSON.parse(json);
  if (!data || typeof data !== 'object') return [];
  const lists = ['news', 'regional', 'searchResults'].map((k) => (data as Record<string, unknown>)[k]);
  return lists
    .flatMap((l) => (Array.isArray(l) ? l : []))
    .slice(0, MAX_ITEMS)
    .flatMap((n: unknown) => {
      if (!n || typeof n !== 'object') return [];
      const o = n as Record<string, unknown>;
      if (o.type !== undefined && o.type !== 'story') return []; // Videos, Sendungen
      return entry(source, o.title, o.firstSentence, o.date);
    });
}

export type Fetch = (url: string) => Promise<string>;
export async function fetchText(raw: string): Promise<string> {
  let u = normalizeFeedUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await request(u, {
      headers: { Accept: 'application/json, application/rss+xml, application/xml' },
      deadlineMs: DEADLINE_MS,
    });
    if (res.location) {
      u = normalizeFeedUrl(new URL(res.location, u).toString());
      continue;
    }
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
    if (res.body.length > MAX_BODY) throw new Error('Antwort ist zu groß');
    return res.body;
  }
  throw new Error('Zu viele Weiterleitungen');
}

interface Slot {
  at: number;
  value: Promise<NewsEntry[]>;
  good?: { at: number; items: NewsEntry[] };
  /** der letzte Abruf ging schief (der alte Stand kann trotzdem noch gelten) */
  failed?: boolean;
}
const cache = new Map<string, Slot>();
/** Jedes neue Radio-Thema ist eine eigene Suchadresse: Einträge ohne Abruf seit 30 min fliegen raus, damit die Liste nicht wächst */
function prune(now: number) {
  for (const [url, slot] of cache) if (now - slot.at > STALE_MS) cache.delete(url);
  for (const [url, at] of loggedAt) if (now - at > LOG_MS) loggedAt.delete(url);
}
const loggedAt = new Map<string, number>();

/** Meldungen einer Quelle; `ok` = Zeit des letzten geglückten Abrufs (null = noch nie bzw. zu lange her),
 *  `failed` = der letzte Abruf ging schief */
export async function load(s: Source, get: Fetch, now: number): Promise<{ items: NewsEntry[]; ok: number | null; failed: boolean }> {
  const slot = cache.get(s.url);
  if (!slot || now - slot.at >= KEEP_MS) {
    const prev = slot?.good;
    const next: Slot = { at: now, value: Promise.resolve([]), good: prev };
    next.value = get(s.url)
      .then((body) => {
        // Zerlegen gehört mit hinein: kaputtes JSON/XML zählt wie ein Netzfehler (alter Stand bleibt, bald neuer Versuch)
        const items = s.kind === 'rss' ? parseRss(body, s.id) : parseTagesschau(body, s.id);
        // feste Quellen sind nie leer – leer heißt Fehlerseite oder geänderter Aufbau (nur die Suche darf nichts finden)
        if (!items.length && !s.url.includes('/search/')) throw new Error('keine Meldungen erkannt');
        next.good = { at: now, items };
        return items;
      })
      .catch((e: unknown) => {
        if (now - (loggedAt.get(s.url) ?? -Infinity) >= LOG_MS) {
          loggedAt.set(s.url, now);
          const msg = messageOf(e).replace(/\s+/g, ' ').slice(0, 160);
          console.warn(`[home] Meldungen von ${s.id} (${new URL(s.url).pathname}) nicht geholt: ${msg}`);
        }
        next.failed = true;
        next.at = now - KEEP_MS + RETRY_MS; // bald wieder versuchen
        return prev && now - prev.at <= STALE_MS ? prev.items : [];
      });
    prune(now);
    cache.set(s.url, next);
  }
  const cur = cache.get(s.url)!;
  const items = await cur.value;
  const ok = cur.good && now - cur.good.at <= STALE_MS ? cur.good.at : null;
  return { items, ok, failed: !!cur.failed };
}

/** nur Tests */
export const resetSources = () => {
  cache.clear();
  loggedAt.clear();
};
