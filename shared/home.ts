// Bereich „Home“: Radiosender, Sonos-Räume und Hausgeräte (Home Connect) – Typen und reine Logik für App und Server.

/** Sender für den Schnellstart. Streams: offizielle Adressen der Sender (https, MP3 – spielt im Browser und auf Sonos).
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
/** Welcher Sender läuft? Über den Stream (Sonos meldet ihn als Name des Senders zurück, den Kompass gesetzt hat) */
export const stationByName = (name: unknown): Station | undefined => STATIONS.find((s) => s.name === name);
/** „Weiter“ beim Radio = nächster Sender der Liste (Sonos kann in einem Radio-Stream nicht weiterspringen) */
export const nextStation = (id: StationId | null | undefined): Station => STATIONS[(STATIONS.findIndex((s) => s.id === id) + 1) % STATIONS.length]!;

export type PlayState = 'playing' | 'paused' | 'idle' | 'buffering';
/** Ein Sonos-Raum (Gruppe) – was läuft und wie laut */
export interface SonosRoom { id: string; name: string; state: PlayState; title: string | null; subtitle: string | null; stationId: StationId | null; volume: number | null; fixedVolume: boolean;
  /** Was läuft, ließ sich für diesen Raum gerade nicht abfragen (sonst sähe es aus wie „nichts läuft“) */
  error?: string }
export interface SonosView { rooms: SonosRoom[]; error: string | null }

export type ApplianceKind = 'washer' | 'dryer' | 'washerDryer';
export type ApplianceState = 'off' | 'ready' | 'delayed' | 'running' | 'paused' | 'action' | 'done' | 'error';
/** Hausgerät für die Karte. `left`: Restzeit in Sekunden zum Zeitpunkt `at` (ms) – die App zählt selbst herunter. */
export interface Appliance { id: string; name: string; kind: ApplianceKind; connected: boolean; state: ApplianceState; left: number | null; progress: number | null; at: number }

/** Verbunden? Eingerichtet (Zugangsdaten des Entwicklerzugangs in der .env)? */
export interface HomeLinkStatus { configured: boolean; connected: boolean; error: string | null }
export interface HomeStatus { sonos: HomeLinkStatus; homeConnect: HomeLinkStatus }
export type HomeProvider = 'sonos' | 'homeconnect';
export const isHomeProvider = (v: unknown): v is HomeProvider => v === 'sonos' || v === 'homeconnect';

/** Sonos-Zustand → unser Zustand (Radio steht beim Pausieren auf IDLE: das zeigen wir als „pausiert“, wenn noch etwas geladen ist) */
export function playState(sonos: unknown): PlayState {
  if (sonos === 'PLAYBACK_STATE_PLAYING') return 'playing';
  if (sonos === 'PLAYBACK_STATE_BUFFERING') return 'buffering';
  if (sonos === 'PLAYBACK_STATE_PAUSED') return 'paused';
  return 'idle';
}

/** Home-Connect-Gerätetyp → Art (andere Geräte zeigt Kompass nicht) */
export function applianceKind(type: unknown): ApplianceKind | null {
  return type === 'Washer' ? 'washer' : type === 'Dryer' ? 'dryer' : type === 'WasherDryer' ? 'washerDryer' : null;
}

const OP = 'BSH.Common.EnumType.OperationState.';
const OP_STATES: Record<string, ApplianceState> = {
  Inactive: 'off', Ready: 'ready', DelayedStart: 'delayed', Run: 'running', Pause: 'paused', ActionRequired: 'action', Finished: 'done', Error: 'error', Aborting: 'ready',
};
export const operationState = (v: unknown): ApplianceState => (typeof v === 'string' && v.startsWith(OP) ? OP_STATES[v.slice(OP.length)] ?? 'ready' : 'ready');

export const KEY = {
  operation: 'BSH.Common.Status.OperationState',
  remaining: 'BSH.Common.Option.RemainingProgramTime',
  progress: 'BSH.Common.Option.ProgramProgress',
  connected: 'BSH.Common.Appliance.Connected',
  disconnected: 'BSH.Common.Appliance.Disconnected',
  finished: 'BSH.Common.Event.ProgramFinished',
} as const;

/** Werte aus Home Connect (Status, Programm-Optionen, Ereignisse) auf ein Gerät anwenden. Rein: liefert ein neues Gerät. */
export function applyItems(a: Appliance, items: readonly { key?: unknown; value?: unknown }[], now: number): Appliance {
  const next = { ...a };
  for (const it of items) {
    if (it.key === KEY.operation) {
      next.state = operationState(it.value);
      if (next.state !== 'running' && next.state !== 'paused' && next.state !== 'delayed') { next.left = null; next.progress = null; }
    } else if (it.key === KEY.remaining && typeof it.value === 'number' && it.value >= 0) {
      next.left = Math.round(it.value);
      next.at = now;
    } else if (it.key === KEY.progress && typeof it.value === 'number') {
      next.progress = Math.max(0, Math.min(100, Math.round(it.value)));
    } else if (it.key === KEY.finished) {
      next.state = 'done';
      next.left = null;
    }
  }
  return next;
}

/** Restzeit jetzt (Sekunden): läuft das Gerät, zählt sie seit `at` herunter; nie unter 0 */
export const leftNow = (a: Pick<Appliance, 'state' | 'left' | 'at'>, now: number): number | null =>
  a.left === null ? null : Math.max(0, a.state === 'running' ? Math.round(a.left - (now - a.at) / 1000) : a.left);

/** Restzeit kurz: „1 Std. 12 Min.“, „12 Min.“, unter einer Minute „1 Min.“ */
export function leftText(sec: number): string {
  const min = Math.max(1, Math.ceil(sec / 60));
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} Std.${m ? ` ${m} Min.` : ''}` : `${m} Min.`;
}
