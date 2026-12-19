// Bereich „Musik“: Radiosender – Typen und reine Logik für App und Server.
import { decodeEntities } from '../../text.ts';

/** Sender für den Schnellstart. Streams: offizielle Adressen der Sender (https, MP3 – spielt im Browser, per AirPlay auch auf Boxen).
 *  `site`: Startseite, von der der Kompass-Rechner das Logo holt (server/addons/music/logos.ts).
 *  `playlist`: Seite des Senders mit Interpret und Titel – für Sender, die das nicht im Stream mitschicken (server/addons/music/onAir.ts).
 *  `live`: Startseite, auf der hinter dem Wort `after` Interpret und Titel stehen (rs2: „Liveradio“, dann Interpret, dann Titel).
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
    slogans: ['JAM FM Berlin'], // schickt der Stream zwischen den Liedern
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

const decode = (v: string) =>
  decodeEntities(v.replace(/<[^>]*>/g, ''))
    .replace(/&#x?[0-9a-f]+;/gi, '') // ungültige Nummern nicht anzeigen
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
export function parseLiveText(html: string, spot: { after: string }): OnAir {
  const texts = html
    .slice(0, 2_000_000)
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
    .split(/<[^>]*>/)
    .map(decode)
    .filter(Boolean);
  const i = texts.findIndex((t) => t.toLowerCase() === spot.after.toLowerCase());
  const [artist, title] = i < 0 ? [] : texts.slice(i + 1, i + 3);
  const fine = (v: string | undefined): v is string => !!v && v.length <= 120 && !/^(jetzt hören|live|play|pause|stopp?)$/i.test(v);
  return fine(artist) && fine(title) ? { artist, title } : NOTHING_ON_AIR;
}
