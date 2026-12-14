// Bereich „Musik“: „Kurz gemeldet“ beim Nachrichtensender – reine Logik für App und Server.
// Der Sender nennt im Stream, worüber er gerade spricht (z. B. „G20-Gipfel hat begonnen“). Kompass führt daraus ein Protokoll:
// je Thema ein Eintrag (neuestes oben, höchstens 20) mit den passenden Meldungen von rbb24/tagesschau – nur Überschrift und
// Kurztext der Redaktion, kein Link nach außen. Musik (Interpret – Titel), Werbung und Sendungsnamen zählen nicht.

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
/** Ein Thema, das im Radio lief: seit wann, und die Meldungen dazu (beste zuerst, höchstens 3) */
export interface TopicEntry {
  topic: string;
  at: string;
  items: NewsEntry[];
}
/** entries: neuestes Thema oben; current = das erste läuft noch. updated = letzter geglückter Abruf (null = keine Quelle erreichbar) */
export interface NewsFeed {
  entries: TopicEntry[];
  current: boolean;
  updated: string | null;
}

/** So viele Themen bleiben im Protokoll, ältere fallen heraus */
export const MAX_TOPICS = 20;
const MAX_ITEMS = 3;
const MAX_AGE_MS = 48 * 3_600_000;

/** Wörter ohne Aussage (ab 4 Buchstaben; kürzere zählen ohnehin nicht). Berlin/Brandenburg steht in fast jeder rbb-Meldung. */
const STOP = new Set(
  (
    'aber alle als auch beim beginnt begonnen bereits bisher dass dabei damit dann denn derzeit diese dieser dieses doch durch eine einem einen ' +
    'einer eines etwa fordert gegen gibt haben hatte heute gestern morgen immer jahr jahre jahren jetzt kann kaum können mehr muss müssen nach ' +
    'neue neuen neuer nicht noch nun oder ohne sagt sagte schon sein seine sich sind soll sollen sollte über unter viel viele vielen wegen ' +
    'weil weiter wenn werden wieder will wird wurde wurden zwei drei zwischen berlin berliner brandenburg brandenburger inforadio rbb24 ' +
    'brandenburgs berlins nachrichten aktuell live interview gespräch hoch hohe hoher niedrig'
  ).split(' '),
);

/** Wortstämme (grob): Kleinbuchstaben, ab 4 Zeichen (Zahlen-Kürzel wie „g20“ ab 3), lange Wörter ohne die letzten 2 Zeichen */
export function stems(text: string): string[] {
  const words = text.toLowerCase().split(/[^a-z0-9äöüß]+/);
  const out = new Set<string>();
  for (const w of words) {
    if (STOP.has(w)) continue;
    if (w.length >= 4 || (w.length === 3 && /\d/.test(w) && /[a-zäöüß]/.test(w))) out.add(w.length > 6 ? w.slice(0, -2) : w);
  }
  return [...out];
}

const meets = (a: string, b: string) => a.startsWith(b) || b.startsWith(a);

/** Punkte: Treffer in der Überschrift zählt doppelt. Ab 2 Punkten passt die Meldung zum Thema. */
export function score(topic: string[], e: NewsEntry): number {
  const title = stems(e.title);
  const text = e.text ? stems(e.text) : [];
  let points = 0;
  for (const t of topic) {
    if (title.some((w) => meets(w, t))) points += 2;
    else if (text.some((w) => meets(w, t))) points += 1;
  }
  return points;
}

const time = (e: NewsEntry) => (e.at ? Date.parse(e.at) || 0 : 0);
const key = (e: NewsEntry) => e.title.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');

/** Suchbegriffe zum Thema: die bis zu 3 längsten Stichwörter (ganze Wörter, ohne Füllwörter) */
export function searchWords(topic: string): string[] {
  const words = [...new Set(topic.split(/[^A-Za-z0-9ÄÖÜäöüß-]+/).filter((w) => w.length >= 4 && !STOP.has(w.toLowerCase())))];
  return words.sort((a, b) => b.length - a.length).slice(0, 3);
}

/** Werbung, Hinweise auf Sendungen und Ähnliches – kein Thema */
const NOT_TOPIC =
  /\b(werbung|anzeige|promo|jingle|gewinnspiel|podcast|app|abonnieren|programm|sendung|sendungen|playlist|musik|wetter|verkehr|staumelder)\b/i;

/** Ist das, was der Sender gerade nennt, ein Nachrichten-Thema? Musik (Interpret – Titel), Werbung, Sendungs- oder Sendernamen nicht. */
export function isNewsTopic(air: { artist: string | null; title: string | null }): air is { artist: null; title: string } {
  if (air.artist || !air.title) return false;
  if (NOT_TOPIC.test(air.title)) return false;
  return stems(air.title).length >= 1 && air.title.trim().split(/\s+/).length >= 2;
}

/** Meldungen zum Thema: aus der Suche reicht ein Stichwort, sonst zwei Punkte (Überschrift zählt doppelt); beste, dann neueste zuerst */
export function matchTopic(topic: string, found: NewsEntry[], others: NewsEntry[], now = Date.now()): NewsEntry[] {
  const words = stems(topic);
  if (!words.length) return [];
  const seen = new Set<string>();
  return [...found.map((e) => ({ e, min: 1 })), ...others.map((e) => ({ e, min: 2 }))]
    .filter(({ e }) => !e.at || now - time(e) <= MAX_AGE_MS)
    .map(({ e, min }) => ({ e, s: score(words, e), min }))
    .filter((x) => x.s >= x.min)
    .sort((a, b) => b.s - a.s || time(b.e) - time(a.e))
    .filter(({ e }) => {
      const k = key(e);
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAX_ITEMS)
    .map(({ e }) => e);
}

const same = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9äöüß]/g, '') === b.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');

/** Protokoll fortschreiben: neues Thema oben (dasselbe wie zuletzt ⇒ kein neuer Eintrag), höchstens 20 */
export function logTopic(log: readonly TopicEntry[], topic: string, now = Date.now()): TopicEntry[] {
  if (log[0] && same(log[0].topic, topic)) return [...log];
  return [{ topic, at: new Date(now).toISOString(), items: [] }, ...log].slice(0, MAX_TOPICS);
}
