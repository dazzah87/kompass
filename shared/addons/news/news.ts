// Bereich „Musik“: „Kurz gemeldet“ beim Nachrichtensender – reine Logik für App und Server.
// Kompass hört den Sender mit (Spracherkennung auf dem Server, shared/addons/news/heard.ts) und führt daraus ein Protokoll: je Thema,
// das gerade gesprochen wurde, ein Eintrag (neuestes oben, höchstens 20) mit der passenden Meldung von rbb24/tagesschau –
// nur Überschrift und Kurztext der Redaktion, kein Link nach außen. Die Themenzeile im Stream zählt nicht (der Sender
// schickt dort seine Schlagzeilen, nicht das, was gerade gesagt wird).

/** Sender, zu denen es Kurzmeldungen gibt */
export const NEWS_STATIONS: readonly string[] = ['info'];
export const hasNews = (stationId: string | null | undefined) => !!stationId && NEWS_STATIONS.includes(stationId);

/** Eine Meldung aus einer Quelle */
export interface NewsEntry {
  title: string;
  text: string | null;
  at: string | null;
  source: string;
}
/** Ein Thema, das im Radio gesagt wurde: seit wann, und die passende Meldung dazu */
export interface TopicEntry {
  topic: string;
  at: string;
  items: NewsEntry[];
  /** aus dem Mithören (shared/addons/news/heard.ts) statt aus dem Stream */
  heard?: boolean;
  /** seit wann die Meldung dazu gefunden ist – die Karte zeigt diese Zeit (ein Beitrag läuft oft Minuten, bevor sie passt) */
  found?: string;
}
/** entries: neuestes Thema oben; current = das erste läuft noch; ear = Zustand des Mithörens. updated = letzter geglückter Abruf (null = keine Quelle erreichbar) */
export interface NewsFeed {
  entries: TopicEntry[];
  current: boolean;
  updated: string | null;
  /** Mithören (Spracherkennung auf dem Server): off = nicht eingerichtet, start = startet, live = hört mit, pause = gestört */
  ear: 'off' | 'start' | 'live' | 'pause';
}

/** So viele Themen bleiben im Protokoll, ältere fallen heraus */
export const MAX_TOPICS = 20;
const MAX_ITEMS = 1;
const MAX_AGE_MS = 48 * 3_600_000;

/** Wörter ohne Aussage (ab 4 Buchstaben; kürzere zählen ohnehin nicht). Berlin/Brandenburg steht in fast jeder rbb-Meldung. */
export const STOP: ReadonlySet<string> = new Set(
  (
    'aber alle als auch beim beginnt begonnen bereits bisher dass dabei damit dann denn derzeit diese dieser dieses doch durch eine einem einen ' +
    'einer eines etwa fordert gegen gibt haben hatte heute gestern morgen immer jahr jahre jahren jetzt kann kaum können mehr muss müssen nach ' +
    'neue neuen neuer nicht noch nun oder ohne sagt sagte schon sein seine sich sind soll sollen sollte über unter viel viele vielen wegen ' +
    'weil weiter wenn werden wieder will wird wurde wurden zwei drei zwischen berlin berliner brandenburg brandenburger inforadio rbb24 ' +
    'brandenburgs berlins nachrichten aktuell live interview gespräch hoch hohe hoher niedrig rbb ard'
  ).split(' '),
);

/** Wortstämme (grob): Kleinbuchstaben, ab 4 Zeichen (Zahlen-Kürzel wie „g20“ ab 3), lange Wörter ohne die letzten 2 Zeichen */
export function stems(text: string): string[] {
  const out = new Set<string>();
  // Abkürzungen mit genau 3 Buchstaben (ETF, SPD, AfD) zählen; nur am Großschreiben erkennbar, deshalb vor dem Kleinmachen.
  // Zwei Buchstaben (EU, US, TV) nicht: über den Wortanfang passten sie zu zu vielem (Euro, Europa, Eule)
  for (const w of text.split(/[^A-Za-zÄÖÜäöüß0-9]+/))
    if (/^[A-ZÄÖÜ][A-Za-zäöü][A-ZÄÖÜ]$/.test(w) && !STOP.has(w.toLowerCase())) out.add(w.toLowerCase());
  const words = text.toLowerCase().split(/[^a-z0-9äöüß]+/);
  for (const w of words) {
    if (STOP.has(w)) continue;
    if (w.length >= 4 || (w.length === 3 && /\d/.test(w) && /[a-zäöüß]/.test(w))) out.add(w.length > 6 ? w.slice(0, -2) : w);
  }
  return [...out];
}

/** Abstand zweier Wörter (Levenshtein: eingefügte, gelöschte, getauschte Buchstaben) */
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length]!;
}

/** Passt ein Wortstamm zum anderen? Anfang gleich – oder bei langen Wörtern fast gleich, weil die Spracherkennung einzelne
 *  Buchstaben verhört („Necklenburg“, „Altersforsorge“): ab 9 Buchstaben einer, ab 13 zwei anders – in den ersten sechs
 *  aber höchstens einer, sonst wären „Landes…“ und „Bundes…“ dasselbe Wort */
export function meets(a: string, b: string): boolean {
  if (a.startsWith(b) || b.startsWith(a)) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  const allowed = short.length >= 13 ? 2 : short.length >= 9 ? 1 : 0;
  if (allowed > 1 && distance(short.slice(0, 6), long.slice(0, 6)) > 1) return false;
  return allowed > 0 && distance(short, long.slice(0, short.length)) <= allowed;
}

/** Steckt das gehörte Wort in einem zusammengesetzten Wort der Meldung? („Austausch“ in „Gefangenenaustausch“) –
 *  erst ab 6 Buchstaben, sonst passt fast alles */
const within = (word: string, heard: string) => heard.length >= 6 && word.includes(heard);

/** Punkte: Treffer in der Überschrift zählt doppelt; dazu, wie viele verschiedene Stichworte vorkommen. Jedes Wort der
 *  Meldung zählt nur einmal („Koalitionsverhandlungen“ und „Koalitionsausschuss“ treffen beide „Koalition“ – ein Treffer) */
export function score(topic: string[], e: NewsEntry): { points: number; hits: number } {
  const title = stems(e.title);
  const text = e.text ? stems(e.text) : [];
  const used = new Set<string>();
  const take = (words: string[], t: string) => {
    const w = words.find((x) => !used.has(x) && (meets(x, t) || within(x, t)));
    if (w) used.add(w);
    return !!w;
  };
  let points = 0;
  let hits = 0;
  for (const t of topic) {
    if (take(title, t)) points += 2;
    else if (take(text, t)) points += 1;
    else continue;
    hits++;
  }
  return { points, hits };
}

const time = (e: NewsEntry) => (e.at ? Date.parse(e.at) || 0 : 0);
/** Meldung höchstens 48 h alt (ohne Zeit: zählt) – die Suche liefert auch Älteres */
export const recent = (e: NewsEntry, now: number) => !e.at || now - time(e) <= MAX_AGE_MS;
export const newsKey = (e: NewsEntry) => e.title.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');

/** Suchbegriffe zum Thema: die bis zu 3 längsten Stichwörter (ganze Wörter, ohne Füllwörter) */
export function searchWords(topic: string): string[] {
  const words = [...new Set(topic.split(/[^A-Za-z0-9ÄÖÜäöüß-]+/).filter((w) => w.length >= 4 && !STOP.has(w.toLowerCase())))];
  return words.sort((a, b) => b.length - a.length).slice(0, 3);
}

/** `taken`: Meldungen, die schon bei einem anderen Thema stehen (newsKey) – jede Meldung erscheint nur einmal.
 *  Meldungen zum Thema: mindestens zwei (ab 6 Stichwörtern drei) verschiedene gehörte Stichworte müssen darin vorkommen, eins davon in der Überschrift (ein einzelnes, oft
 *  falsch verstandenes Wort führte sonst zu fremden Meldungen, z. B. Politik während einer Reportage); beste, dann neueste zuerst */
export function matchTopic(
  topic: string,
  found: NewsEntry[],
  others: NewsEntry[],
  now = Date.now(),
  taken: ReadonlySet<string> = new Set(),
): NewsEntry[] {
  // Allerweltswörter zählen nicht: was in vielen der allgemeinen Meldungen vorkommt (Länder, Gesetz, Angriffe …),
  // sagt nichts über den Beitrag. Gezählt nur in den allgemeinen Listen – Suchtreffer enthalten das Wort ja immer.
  // dieselbe Meldung steht oft in mehreren Listen (rbb24, tagesschau …) – sie zählt nur einmal
  const uniq = [...new Map(others.map((e) => [newsKey(e), e])).values()];
  const generic = Math.max(GENERIC, uniq.length / 12);
  const count = new Map(stems(topic).map((w) => [w, uniq.filter((e) => score([w], e).hits).length]));
  const words = [...count.keys()].filter((w) => count.get(w)! < generic);
  if (words.length < 2) return [];
  // Mindestens ein Treffer muss etwas Besonderes sein (steht in höchstens 2 allgemeinen Meldungen, z. B. ein Name):
  // „AfD · Landesregierung · Fraktion“ passen sonst zu jeder Landtagsmeldung. Passen zwei Stichwörter mehr als nötig,
  // reicht das auch (das große Thema des Tages steht in vielen Meldungen, z. B. „Medienstaatsverträge · Sachsen-Anhalt …“)
  const special = (e: NewsEntry) => words.some((w) => count.get(w)! <= RARE && score([w], e).hits);
  // Ein Beitrag sammelt bis zu 8 Wörter; je mehr Wörter, desto eher passen zwei zufällig ⇒ ab 6 Wörtern drei nötig
  const need = words.length >= 6 ? 3 : 2;
  const seen = new Set<string>();
  return [...found, ...others]
    .filter((e) => recent(e, now))
    .map((e) => ({ e, s: score(words, e) }))
    .filter(({ e, s }) => s.hits >= need && s.points >= need + 1 && (special(e) || s.hits >= need + 2)) // davon mindestens eins in der Überschrift
    .sort((a, b) => b.s.points - a.s.points || time(b.e) - time(a.e))
    .filter(({ e }) => {
      const k = newsKey(e);
      if (!k || seen.has(k) || taken.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAX_ITEMS)
    .map(({ e }) => e);
}
/** ab so vielen allgemeinen Meldungen (mindestens, sonst jede 12.) gilt ein Wort als Allerweltswort – große Themen des Tages
 *  stehen zwar auch in mehreren Meldungen, aber selten in jeder zwölften */
const GENERIC = 4;
const RARE = 2;

/** Fürs Server-Protokoll: die beste Meldung, die (noch) nicht passt – zeigt, woran ein Treffer scheiterte */
export function nearest(topic: string, found: NewsEntry[], others: NewsEntry[], now = Date.now()) {
  const words = stems(topic);
  const best = [...found, ...others]
    .filter((e) => recent(e, now))
    .map((e) => ({ e, ...score(words, e) }))
    .sort((a, b) => b.points - a.points)[0];
  return best && best.points > 0 ? { title: best.e.title, hits: best.hits, inText: inText(topic, best.e) } : null;
}

/** Fürs Server-Protokoll: gehörte Wörter, die nur im Kurztext der Meldung stehen, nicht in der Überschrift. Damit lässt
 *  sich eine Protokollzeile als Fall in shared/addons/news/news-cases.txt nachstellen, ohne den Kurztext selbst mitzuschreiben */
export function inText(topic: string, e: NewsEntry): string[] {
  if (!e.text) return [];
  return topic
    .split(' · ')
    .filter((w) => stems(w).length && !score(stems(w), { ...e, text: null }).hits && score(stems(w), { ...e, title: '' }).hits);
}

/** Suchanfragen: je zwei Stichwörter zusammen (die Suche verlangt alle Wörter – ein falsch verstandenes verhindert sonst jeden Treffer) */
export function searchPairs(topic: string): string[][] {
  const w = searchWords(topic);
  const out: string[][] = [];
  for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) out.push([w[i]!, w[j]!]);
  return out.length ? out : w.map((x) => [x]);
}
