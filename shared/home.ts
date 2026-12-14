// Bereich „Musik“: Radiosender – Typen und reine Logik für App und Server.

/** Sender für den Schnellstart. Streams: offizielle Adressen der Sender (https, MP3 – spielt im Browser, per AirPlay auch auf Boxen).
 *  `site`: Startseite, von der der Kompass-Rechner das Logo holt (server/home/logos.ts).
 *  `playlist`: Seite des Senders mit Interpret und Titel – für Sender, die das nicht im Stream mitschicken (server/home/onAir.ts).
 *  `live`: Startseite, auf der hinter dem Wort `after` Interpret und Titel stehen (rs2: „Liveradio“, dann Interpret, dann Titel).
 *    `time`: erst die nächste Uhrzeit („21:24“) suchen, `titleFirst`: Titel vor Interpret (JAM FM: Liste „Titelsuche“, neuester Titel oben).
 *  `slogans`: Sprüche, die der Sender statt eines Titels in den Stream schreibt – zählen als „nichts“. */
export const STATIONS = [
  {
    id: 'info',
    name: 'rbb24 Inforadio',
    short: 'Info',
    stream: 'https://dispatcher.rndfnk.com/rbb/inforadio/live/mp3/mid',
    site: 'https://www.inforadio.de/',
  },
  {
    id: 'eins',
    name: 'radioeins',
    short: 'eins',
    stream: 'https://dispatcher.rndfnk.com/rbb/radioeins/live/mp3/mid',
    site: 'https://www.radioeins.de/',
    playlist: 'https://www.radioeins.de/include/rad/nowonair/now_on_air.html',
  },
  {
    id: 'jam',
    name: 'JAM FM',
    short: 'JAM FM',
    stream: 'https://rtlberlin.streamabc.net/rtlb-jamfmlive-mp3-128-6002587',
    site: 'https://www.jam.fm/',
    live: { url: 'https://www.jam.fm/', after: 'Titelsuche', time: true, titleFirst: true },
  },
  {
    id: 'rs2',
    name: '94,3 rs2',
    short: '94,3 rs2',
    stream: 'https://stream.rs2.de/rs2/mp3-128',
    site: 'https://www.rs2.de/',
    live: { url: 'https://www.rs2.de/', after: 'Liveradio' },
    slogans: ['Berlins beste Musik'],
  },
] as const;
export type Station = (typeof STATIONS)[number];
export type StationId = Station['id'];
export const stationById = (id: unknown): Station | undefined => STATIONS.find((s) => s.id === id);
/** „Weiter“ beim Radio = nächster Sender der Liste (in einem Radio-Stream gibt es kein Weiterspringen) */
export const nextStation = (id: StationId | null | undefined): Station =>
  STATIONS[(STATIONS.findIndex((s) => s.id === id) + 1) % STATIONS.length]!;

/** Was gerade läuft (aus den Angaben im Stream). Beides null ⇒ der Sender sagt nichts (z. B. Wortbeitrag, Nachrichten). */
export interface OnAir {
  artist: string | null;
  title: string | null;
}
export const NOTHING_ON_AIR: OnAir = { artist: null, title: null };

/** „Interpret - Titel“ aus dem Stream zerlegen. Nur der Sendername, Werbung oder Leeres zählt als „nichts“. */
export function parseOnAir(raw: string | null | undefined, s: Station): OnAir {
  const text = (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 200); // Angaben aus fremdem Stream: Länge begrenzen
  if (!text) return NOTHING_ON_AIR;
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
  if ([s.name, s.short].some((n) => norm(n) === norm(text)) || /^(werbung|ad|advert|commercial)s?$/i.test(text)) return NOTHING_ON_AIR;
  if ('slogans' in s && s.slogans.some((x) => norm(text).includes(norm(x)))) return NOTHING_ON_AIR;
  const i = text.indexOf(' - ');
  if (i < 0) return { artist: null, title: text };
  const artist = text.slice(0, i).trim();
  const title = text.slice(i + 3).trim();
  if (!title) return { artist: null, title: artist || null };
  if (!artist || [s.name, s.short].some((n) => norm(n) === norm(artist))) return { artist: null, title };
  return { artist, title };
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (v: string) =>
  v
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (m, e: string) => {
      const code = e[0] === '#' ? (e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : NaN;
      if (Number.isFinite(code)) return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);

/** „Läuft gerade“-Seite eines Senders (rbb, z. B. radioeins): `<p class="artist">…</p><p class="songtitle">…</p>`; leer = Wortbeitrag */
export function parseNowPage(html: string): OnAir {
  const field = (cls: string) => {
    const m = new RegExp(`<p[^>]*class=["'][^"']*\\b${cls}\\b[^"']*["'][^>]*>([\\s\\S]*?)</p>`, 'i').exec(html.slice(0, 20_000));
    return m ? decode(m[1]!) || null : null;
  };
  const title = field('songtitle');
  return title ? { artist: field('artist'), title } : NOTHING_ON_AIR;
}

/** Startseite eines Senders (rs2): hinter dem Wort `after` stehen Interpret und Titel als eigene Texte. Unplausibles ⇒ nichts. */
export interface LiveSpot {
  after: string;
  time?: boolean;
  titleFirst?: boolean;
}
export function parseLiveText(html: string, spot: LiveSpot): OnAir {
  const texts = html
    .slice(0, 2_000_000)
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
    .split(/<[^>]*>/)
    .map(decode)
    .filter(Boolean);
  const fine = (v: string | undefined): v is string =>
    !!v && v.length <= 120 && !/^(jetzt hören|live|play|pause|stopp?|\d{1,2}:\d{2})$/i.test(v);
  // jede Fundstelle des Worts probieren (es kann z. B. auch im Menü stehen)
  for (let i = 0; i < texts.length; i++) {
    if (texts[i]!.toLowerCase() !== spot.after.toLowerCase()) continue;
    let at = i + 1;
    if (spot.time) {
      const t = texts.slice(at, at + 6).findIndex((v) => /^\d{1,2}:\d{2}$/.test(v));
      if (t < 0) continue;
      at += t + 1;
    }
    const [a, b] = texts.slice(at, at + 2);
    const [artist, title] = spot.titleFirst ? [b, a] : [a, b];
    if (fine(artist) && fine(title)) return { artist, title };
  }
  return NOTHING_ON_AIR;
}
