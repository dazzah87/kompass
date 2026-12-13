// Bereich „HomeKit“: Radiosender – Typen und reine Logik für App und Server.

/** Sender für den Schnellstart. Streams: offizielle Adressen der Sender (https, MP3 – spielt im Browser, per AirPlay auch auf Boxen).
 *  `site`: Startseite, von der der Kompass-Rechner das Logo holt (server/home/logos.ts). */
export const STATIONS = [
  { id: 'info', name: 'rbb24 Inforadio', short: 'Info', stream: 'https://dispatcher.rndfnk.com/rbb/inforadio/live/mp3/mid', site: 'https://www.inforadio.de/' },
  { id: 'eins', name: 'radioeins', short: 'eins', stream: 'https://dispatcher.rndfnk.com/rbb/radioeins/live/mp3/mid', site: 'https://www.radioeins.de/' },
  { id: 'jam', name: 'JAM FM', short: 'JAM FM', stream: 'https://rtlberlin.streamabc.net/rtlb-jamfmlive-mp3-128-6002587', site: 'https://www.jam.fm/' },
  { id: 'rs2', name: '94,3 rs2', short: '94,3 rs2', stream: 'https://stream.rs2.de/rs2/mp3-128', site: 'https://www.rs2.de/' },
] as const;
export type Station = (typeof STATIONS)[number];
export type StationId = Station['id'];
export const stationById = (id: unknown): Station | undefined => STATIONS.find((s) => s.id === id);
/** „Weiter“ beim Radio = nächster Sender der Liste (in einem Radio-Stream gibt es kein Weiterspringen) */
export const nextStation = (id: StationId | null | undefined): Station => STATIONS[(STATIONS.findIndex((s) => s.id === id) + 1) % STATIONS.length]!;

/** Was gerade läuft (aus den Angaben im Stream). Beides null ⇒ der Sender sagt nichts (z. B. Wortbeitrag, Nachrichten). */
export interface OnAir { artist: string | null; title: string | null }
export const NOTHING_ON_AIR: OnAir = { artist: null, title: null };

/** „Interpret - Titel“ aus dem Stream zerlegen. Nur der Sendername, Werbung oder Leeres zählt als „nichts“. */
export function parseOnAir(raw: string | null | undefined, s: Station): OnAir {
  const text = (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 200); // Angaben aus fremdem Stream: Länge begrenzen
  if (!text) return NOTHING_ON_AIR;
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
  if ([s.name, s.short].some((n) => norm(n) === norm(text)) || /^(werbung|ad|advert|commercial)s?$/i.test(text)) return NOTHING_ON_AIR;
  const i = text.indexOf(' - ');
  if (i < 0) return { artist: null, title: text };
  const artist = text.slice(0, i).trim();
  const title = text.slice(i + 3).trim();
  if (!title) return { artist: null, title: artist || null };
  if (!artist || [s.name, s.short].some((n) => norm(n) === norm(artist))) return { artist: null, title };
  return { artist, title };
}
