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
/** hit = passt zum Thema, das gerade im Radio läuft; heard = wann eine Meldung zuletzt zum Radio-Thema passte (null = nie) */
export interface NewsItem extends NewsEntry {
  hit: boolean;
  heard: string | null;
}
export interface NewsFeed {
  topic: string | null;
  items: NewsItem[];
}
/** Gemerkt je Meldung (Schlüssel aus der Überschrift): Zeitpunkt, zu dem sie zuletzt zum Radio-Thema passte */
export type Heard = Readonly<Record<string, number>>;

/** Mitlaufende Liste: höchstens so viele Meldungen, ältere fallen raus */
export const MAX_NEWS = 20;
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

/** Mitlaufende Liste: neueste Meldung oben, höchstens 20; doppelte und über 48 h alte fallen weg.
 *  Passt eine Meldung zum Thema im Radio, merkt `heard` sich die Zeit – so bleibt sichtbar, was vorhin lief. Gemerkt wird nur,
 *  was noch in der Liste steht; was herausfällt, ist vergessen. */
export function pickNews(
  topic: string | null,
  entries: NewsEntry[],
  now = Date.now(),
  heard: Heard = {},
): { items: NewsItem[]; heard: Heard } {
  const seen = new Set<string>();
  const list = entries
    .filter((e) => !e.at || now - time(e) <= MAX_AGE_MS)
    .sort((a, b) => time(b) - time(a))
    .filter((e) => {
      const k = key(e);
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAX_NEWS);
  const words = topic ? stems(topic) : [];
  const next: Record<string, number> = {};
  const items = list.map((e) => {
    const k = key(e);
    const hit = words.length > 0 && score(words, e) >= 2;
    const at = hit ? now : heard[k];
    if (at !== undefined) next[k] = at;
    return { ...e, hit, heard: at !== undefined ? new Date(at).toISOString() : null };
  });
  return { items, heard: next };
}
