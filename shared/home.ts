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
