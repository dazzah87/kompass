// Bereich „Musik“: Kurzmeldungen zum Radio-Thema – reine Logik für App und Server.
// Der Nachrichtensender schickt sein Thema im Stream mit (z. B. „G20-Gipfel hat begonnen“). Der Kompass-Rechner sucht dazu
// passende Meldungen aus Nachrichten-Feeds; gezeigt werden nur Überschrift und Kurztext der Redaktion, kein Link nach außen.

/** Sender, zu denen es Kurzmeldungen gibt */
export const NEWS_STATIONS: readonly string[] = ['info'];
export const hasNews = (stationId: string | null | undefined) => !!stationId && NEWS_STATIONS.includes(stationId);

/** Eine Meldung aus einem Feed */
export interface NewsEntry {
  title: string;
  text: string | null;
  at: string | null;
  source: string;
}
/** hit = passt zum Thema im Radio */
export interface NewsItem extends NewsEntry {
  hit: boolean;
}
export interface NewsFeed {
  topic: string | null;
  items: NewsItem[];
}

const MAX_HITS = 5;
const MAX_ITEMS = 10;
const MAX_AGE_MS = 48 * 3_600_000;

/** Wörter ohne Aussage (ab 4 Buchstaben; kürzere zählen ohnehin nicht). Berlin/Brandenburg steht in fast jeder rbb-Meldung. */
const STOP = new Set(
  (
    'aber alle als auch beim beginnt begonnen bereits bisher dass dabei damit dann denn derzeit diese dieser dieses doch durch eine einem einen ' +
    'einer eines etwa fordert gegen gibt haben hatte heute gestern morgen immer jahr jahre jahren jetzt kann kaum können mehr muss müssen nach ' +
    'neue neuen neuer nicht noch nun oder ohne sagt sagte schon sein seine sich sind soll sollen sollte über unter viel viele vielen wegen ' +
    'weil weiter wenn werden wieder will wird wurde wurden zwei drei zwischen berlin berliner brandenburg brandenburger inforadio rbb24 ' +
    'nachrichten aktuell live interview gespräch'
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

/** Liste für die Anzeige: passende Meldungen zuerst (beste zuerst), dann die neuesten; doppelte und über 48 h alte fallen weg. */
export function pickNews(topic: string | null, entries: NewsEntry[], now = Date.now()): NewsItem[] {
  const seen = new Set<string>();
  const fresh = entries
    .filter((e) => !e.at || now - time(e) <= MAX_AGE_MS)
    .sort((a, b) => time(b) - time(a))
    .filter((e) => {
      const k = key(e);
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  const words = topic ? stems(topic) : [];
  const scored = fresh.map((e) => ({ e, s: words.length ? score(words, e) : 0 }));
  const hits = scored
    .filter((x) => x.s >= 2)
    .sort((a, b) => b.s - a.s)
    .slice(0, MAX_HITS);
  const rest = scored.filter((x) => !hits.includes(x));
  return [...hits.map((x) => ({ ...x.e, hit: true })), ...rest.map((x) => ({ ...x.e, hit: false }))].slice(0, MAX_ITEMS);
}
