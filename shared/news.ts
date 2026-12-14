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
/** updated = letzter geglückter Abruf irgendeiner Quelle (null = keine erreichbar) */
export interface NewsFeed {
  topic: string | null;
  items: NewsItem[];
  updated: string | null;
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

const MAX_HITS = 5;

/** Mitlaufende Liste: neueste Meldung oben, höchstens 20; doppelte und über 48 h alte fallen weg. Meldungen zum Thema im Radio
 *  (bis zu 5) bleiben drin, auch wenn sie älter sind. `found` = Treffer der Suche nach dem Thema: dort reicht ein Stichwort.
 *  `heard` merkt sich, wann eine Meldung zum Thema passte – so bleibt sichtbar, was vorhin lief; Herausgefallenes ist vergessen. */
export function pickNews(
  topic: string | null,
  entries: NewsEntry[],
  now = Date.now(),
  heard: Heard = {},
  found: NewsEntry[] = [],
): { items: NewsItem[]; heard: Heard } {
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
  const searched = new Set(found.map(key));
  const isHit = (e: NewsEntry) => words.length > 0 && score(words, e) >= (searched.has(key(e)) ? 1 : 2);
  const hits = new Set(fresh.filter(isHit).slice(0, MAX_HITS));
  const rest = fresh.filter((e) => !hits.has(e)).slice(0, Math.max(0, MAX_NEWS - hits.size));
  const keep = new Set([...hits, ...rest]);
  const next: Record<string, number> = {};
  const items = fresh
    .filter((e) => keep.has(e))
    .map((e) => {
      const k = key(e);
      const hit = hits.has(e);
      const at = hit ? now : heard[k];
      if (at !== undefined) next[k] = at;
      return { ...e, hit, heard: at !== undefined ? new Date(at).toISOString() : null };
    });
  return { items, heard: next };
}
