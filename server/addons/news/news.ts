// „Kurz gemeldet“ (Bereich „Musik“): Protokoll dessen, was beim Nachrichtensender gerade gesprochen wurde. Kompass hört mit
// (server/addons/news/listen.ts, Spracherkennung auf dem Server), macht aus dem Gehörten Stichwörter (shared/addons/news/heard.ts) und sucht
// dazu bei tagesschau und in den Meldungen von rbb24/tagesschau die passende Meldung (server/addons/news/newsSources.ts).
// Zugeordnet wird nach dem Sinn (server/addons/news/newsSense.ts, kleines Sprachmodell auf dem Server); ist das nicht
// eingerichtet oder gestört, nach gemeinsamen Stichwörtern (matchTopic).
// Neueste Themen oben, höchstens 20; alles nur im Speicher (rbb erlaubt die Nutzung, nicht das Archivieren);
// Ausnahme: die Mitschrift zum Nachschärfen (server/addons/news/mitschrift.ts, 7 Tage).
// Ein Thema ohne Treffer wird weiter gesucht – Meldungen erscheinen oft erst nach dem Beitrag – und fällt nach 3 min heraus.
// Hört Kompass nicht mit (nicht eingerichtet, gestört), kommt nichts Neues dazu; die Karte zeigt den Grund (`ear`).
import {
  inText,
  matchTopic,
  nearest,
  newsKey,
  searchPairs,
  type NewsEntry,
  type NewsFeed,
  type TopicEntry,
} from '../../../shared/addons/news/news.ts';
import type { Station } from '../../../shared/addons/music/home.ts';
import { dropUnmatched, heardTopic, keywords, logHeard } from '../../../shared/addons/news/heard.ts';
import { senseNote } from '../../../shared/addons/news/sense.ts';
import { hearing } from './listen.ts';
import { writeMitschrift } from './mitschrift.ts';
import { senseEither, topicText, type Sensed, type SenseTry } from './newsSense.ts';
import { senseUsable } from './sense.ts';
import { fetchText, load, resetSources, searchUrl, SOURCES, type Fetch } from './newsSources.ts';

const RETRY_MS = 15 * 60_000;
const HEARD_KEEP_MS = 3 * 60_000;
const HINT_WORDS = 40;
/** je Sender: Protokoll der Themen (neuestes oben) */
const logBy = new Map<string, TopicEntry[]>();
/** je Sender: Spickzettel aus den Schlagzeilen des letzten Abrufs */
const hintBy = new Map<string, string>();

/** Suche bei tagesschau: je zwei Stichwörter eine Anfrage (jede mit eigenem 3-min-Speicher), Ergebnisse zusammen;
 *  `failed`: mindestens eine Anfrage ging zuletzt schief – fürs Protokoll, sonst sähe das aus wie „nichts gefunden“ */
async function search(topic: string, get: Fetch, now: number): Promise<{ items: NewsEntry[]; failed: boolean }> {
  const lists = await Promise.all(searchPairs(topic).map((w) => load({ id: 'tagesschau', kind: 'json', url: searchUrl(w) }, get, now)));
  return { items: lists.flatMap((l) => l.items), failed: lists.some((l) => l.failed) };
}

/** Server-Protokoll zum Nachschärfen (`grep Gehört /var/log/kompass/server.log`): je Thema eine Zeile beim Hören, eine beim
 *  Treffer bzw. beim Verwerfen mit der knapp verfehlten Meldung. Nur Gehörtes aus dem Radio, nichts Persönliches. */
const told = new Map<string, 'open' | 'hit'>();
const near = new Map<string, string>();
/** Themen, bei denen die letzte Suche gestört war */
const failedSearch = new Set<string>();
/** je Thema: zuletzt Gehörtes (~20 s) und der Beitrag bis jetzt – damit fragt der Sinn-Vergleich; und wie ein Treffer zustande kam */
const textBy = new Map<string, { jetzt: string; beitrag: string }>();
const hitNote = new Map<string, string>();
/** Mitschrift (server/addons/news/mitschrift.ts): zuletzt geschriebene Meldungsliste je Sender und Mitschrift je Thema – nur Neues */
const listBy = new Map<string, string>();
const wroteBy = new Map<string, string>();
/** „Kurztext: …“ – gehörte Wörter, die nur im Kurztext stehen (der Kurztext selbst kommt nicht ins Protokoll) */
const textNote = (words: string[], open: string, close: string) => (words.length ? `${open}Kurztext: ${words.join(', ')}${close}` : '');
const tag = (e: TopicEntry) => e.at; // die Stichwörter wachsen, solange der Beitrag läuft
function report(before: readonly TopicEntry[], after: readonly TopicEntry[]) {
  const kept = new Set(after.map(tag));
  for (const e of before) {
    const k = tag(e);
    if (kept.has(k)) continue;
    if (told.get(k) === 'open')
      console.log(`[home] Gehört ohne Meldung: „${e.topic}“${near.get(k) ?? ''}${failedSearch.has(k) ? ' (Suche gestört)' : ''}`);
    told.delete(k);
    near.delete(k);
    failedSearch.delete(k);
    textBy.delete(k);
    hitNote.delete(k);
    wroteBy.delete(`${k} jetzt`);
    wroteBy.delete(`${k} beitrag`);
  }
  for (const e of after) {
    const k = tag(e);
    if (e.items.length && told.get(k) !== 'hit') {
      told.set(k, 'hit');
      near.delete(k);
      const how = hitNote.get(k) ?? textNote(inText(e.topic, e.items[0]!), ' (', ')');
      console.log(`[home] Gehört mit Meldung: „${e.topic}“ → „${e.items[0]!.title}“${how}`);
    } else if (!e.items.length && !told.has(k)) {
      told.set(k, 'open');
      console.log(`[home] Gehört: „${e.topic}“`);
    }
  }
}

/** je Sender: der laufende Abruf. Fragen Wand-iPad und iPhone gleichzeitig, läuft der zweite erst danach – sonst
 *  überschreibt einer das Protokoll des anderen (Meldung verschwindet kurz, Thema doppelt im Server-Protokoll) */
const running = new Map<string, Promise<unknown>>();

/** Protokoll des Senders, mit dem Thema von jetzt fortgeschrieben; `current` = das oberste läuft noch */
export function newsFor(s: Station, get: Fetch = fetchText, now?: number): Promise<NewsFeed> {
  const run = (running.get(s.id) ?? Promise.resolve()).then(() => update(s, get, now ?? Date.now()));
  const done = run.catch(() => {});
  running.set(s.id, done);
  void done.then(() => running.get(s.id) === done && running.delete(s.id));
  return run;
}

async function update(s: Station, get: Fetch, now: number): Promise<NewsFeed> {
  // erst mithören (startet sofort), dann die Schlagzeilen holen (dauert beim Neuladen bis zu 8 s). Spickzettel: Namen und
  // Begriffe aus den Schlagzeilen des letzten Abrufs – die Spracherkennung verhört sie dann seltener
  const ear = hearing(s, now, hintBy.get(s.id) ?? '');
  const lists = await Promise.all(SOURCES.map((src) => load(src, get, now)));
  const others = lists.flatMap((l) => l.items);
  noteLists(s.id, others, now);
  hintBy.set(s.id, keywords(others.map((e) => e.title).join('. '), HINT_WORDS).join(', '));
  const topic = ear.live && ear.text ? heardTopic(ear.text) : null;
  const before = logBy.get(s.id) ?? [];
  let log = before;
  if (topic) log = logHeard(log, topic, now);
  log = dropUnmatched(log, now, HEARD_KEEP_MS);
  if (topic && log[0] && ear.text) textBy.set(tag(log[0]), { jetzt: ear.text, beitrag: topicText(ear.heard, Date.parse(log[0].at), now) });
  // gesucht wird nur für Themen ohne Meldung (jede Suche hat ihren eigenen 3-min-Speicher); steht die Meldung schon,
  // bleibt sie – auch wenn der Beitrag weiterläuft – und keine Meldung erscheint bei zwei Themen
  const open = log.filter((e, i) => !e.items.length && ((i === 0 && topic) || now - Date.parse(e.at) <= RETRY_MS));
  const found = await Promise.all(open.map((e) => search(e.topic, get, now)));
  const shown = log.flatMap((e) => e.items);
  const taken = new Set(shown.map(newsKey));
  const sensed = senseUsable(now) ? await senseAll(open, found, others, shown, now) : [];
  const fresh = new Map<TopicEntry, NewsEntry[]>();
  open.forEach((e, i) => {
    const { items: hits, failed } = found[i]!;
    if (failed) failedSearch.add(tag(e));
    else failedSearch.delete(tag(e));
    const sn = sensed[i]?.pick;
    if (sn !== undefined && sn !== null) {
      fresh.set(e, sense(e, sn, taken));
      return void noteSense(e, sensed[i]!.tries, fresh.get(e)!, now);
    }
    const items = matchTopic(e.topic, hits, others, now, taken);
    items.forEach((n) => taken.add(newsKey(n)));
    fresh.set(e, items);
    const n = items.length ? null : nearest(e.topic, hits, others, now);
    if (n) near.set(tag(e), ` (am nächsten: „${n.title}“, ${n.hits} Stichwort${n.hits === 1 ? '' : 'e'}${textNote(n.inText, '; ', '')})`);
  });
  const at = new Date(now).toISOString();
  log = log.map((e) => {
    const items = fresh.get(e);
    return items && items.length ? { ...e, items, found: at } : e;
  });
  report(before, log);
  logBy.set(s.id, log);
  const ok = lists.map((l) => l.ok).filter((t): t is number => t !== null);
  const current = !!topic && !!log[0];
  const updated = ok.length ? new Date(Math.max(...ok)).toISOString() : null;
  return { entries: log, current, updated, ear: ear.state };
}

/** Sinn-Vergleich für alle offenen Themen (je Thema das zuletzt Gehörte gegen Suchtreffer und allgemeine Meldungen) */
function senseAll(open: TopicEntry[], found: { items: NewsEntry[] }[], others: NewsEntry[], shown: NewsEntry[], now: number) {
  return Promise.all(
    open.map((e, i) => {
      const heard = textBy.get(tag(e));
      return heard ? senseEither(heard, [...found[i]!.items, ...others], shown, now) : null;
    }),
  );
}

/** Ergebnis des Sinn-Vergleichs übernehmen: Treffer (nicht schon bei einem anderen Thema) oder die knapp verfehlte fürs Protokoll */
function sense(e: TopicEntry, sn: Sensed | 'wait', taken: Set<string>): NewsEntry[] {
  if (sn === 'wait' || !sn.best) return [];
  const k = tag(e);
  if (sn.hit && !taken.has(newsKey(sn.hit))) {
    taken.add(newsKey(sn.hit));
    hitNote.set(k, ` (${senseNote(sn.best)})`);
    return [sn.hit];
  }
  near.set(k, ` (Sinn am nächsten: „${sn.best.title}“, ${senseNote(sn.best)})`);
  return [];
}

/** Meldungsliste in die Mitschrift, wenn sie sich geändert hat */
function noteLists(id: string, others: NewsEntry[], now: number) {
  const keys = others.map(newsKey).join('|');
  if (listBy.get(id) === keys) return;
  listBy.set(id, keys);
  const items = others.map(({ title, text, source, at }) => ({ title, text, source, at }));
  void writeMitschrift({ t: 'news', at: new Date(now).toISOString(), items }, now);
}

/** Gehörtes (zuletzt und ganzer Beitrag) mit den ähnlichsten Meldungen und der Entscheidung in die Mitschrift, je Text nur
 *  einmal; `start` = Beginn des Themas, so zeigt die Mitschrift auch, wie lange es bis zur Meldung gedauert hat */
function noteSense(e: TopicEntry, tries: SenseTry[], items: NewsEntry[], now: number) {
  const at = new Date(now).toISOString();
  for (const { kind, text, sn } of tries) {
    const k = `${tag(e)} ${kind}`;
    if (!sn || sn === 'wait' || wroteBy.get(k) === text) continue;
    wroteBy.set(k, text);
    const lead = sn.best ? Math.round(sn.best.lead * 1000) / 1000 : null;
    const pick = items[0]?.title ?? null;
    void writeMitschrift({ t: 'sense', at, start: e.at, kind, topic: e.topic, text, top: sn.top, lead, pick }, now);
  }
}

/** nur Tests */
export const resetNews = () => {
  resetSources();
  logBy.clear();
  hintBy.clear();
  running.clear();
  told.clear();
  near.clear();
  failedSearch.clear();
  textBy.clear();
  hitNote.clear();
  listBy.clear();
  wroteBy.clear();
};
