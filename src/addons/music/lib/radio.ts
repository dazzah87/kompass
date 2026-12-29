// Ein Player für den Bereich „Musik“ (ein <audio> für die ganze App: läuft weiter, wenn man den Bereich wechselt).
// Quellen: Radio (ein Sender) oder Plex (eine Warteschlange von Titeln, spielt von selbst weiter). Startet die eine, endet die andere.
// iPad/iPhone: Lautstärke lässt sich nicht per Seite ändern (nur mit den Tasten am Gerät) – `volumeWorks` sagt das der Bühne.
// AirPlay: nur Safari kennt die Boxen-Auswahl (webkitShowPlaybackTargetPicker); `airplay` sagt, ob es sie gibt (dann immer
// zeigen – Safari meldet gefundene Boxen nicht verlässlich), `wireless`, ob der Ton schon über AirPlay läuft. Andere Browser: beides false.
// `connecting`: gestartet, aber noch kein Ton (z. B. Sonos per AirPlay braucht oft viele Sekunden). Kommt nach STALL_MS noch
// nichts, startet ein Sender einmal neu; danach (und bei Plex sofort) gilt es als Störung.
import { STATIONS, stationById, type StationId } from '../../../../shared/addons/music/home';
import type { PlexTrack } from '../../../../shared/addons/music/plex';
import { bindNowPlaying } from './nowPlaying';
import { createPlayhead } from './playhead';

export type Source = 'radio' | 'plex';
export interface RadioState {
  source: Source | null;
  stationId: StationId | null;
  queue: PlexTrack[];
  index: number;
  playing: boolean;
  volume: number;
  volumeWorks: boolean;
  error: boolean;
  airplay: boolean;
  wireless: boolean;
  connecting: boolean;
}
type AudioLike = Pick<
  HTMLAudioElement,
  'src' | 'volume' | 'play' | 'pause' | 'removeAttribute' | 'load' | 'addEventListener' | 'setAttribute'
> & {
  /** nur Safari */ webkitShowPlaybackTargetPicker?: () => void;
  /** nur Safari */ webkitCurrentPlaybackTargetIsWireless?: boolean;
};

export const streamUrl = (trackId: string) => `/api/home/plex/stream/${encodeURIComponent(trackId)}`;
const EMPTY = { source: null, stationId: null, queue: [] as PlexTrack[], index: 0 };
export const STALL_MS = 20_000;

/** iPad/iPhone: Apple lässt Webseiten die Lautstärke nicht ändern. Neuere iPadOS melden den gesetzten Wert trotzdem
 *  zurück (der Ton bleibt gleich laut) – deshalb am Gerät erkennen, nicht nur am Rücklesen. iPad meldet sich als „Macintosh“. */
export const isAppleTouch = (ua: string, touchPoints: number) => /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);

export function createRadio(make: () => AudioLike, appleTouch = false) {
  let audio: AudioLike | null = null;
  let state: RadioState = {
    ...EMPTY,
    playing: false,
    volume: 50,
    volumeWorks: true,
    error: false,
    airplay: false,
    wireless: false,
    connecting: false,
  };
  const subs = new Set<() => void>();
  const set = (patch: Partial<RadioState>) => {
    state = { ...state, ...patch };
    subs.forEach((f) => f());
  };
  let stall: ReturnType<typeof setTimeout> | null = null;
  let retried = false;
  const settle = () => {
    if (stall) clearTimeout(stall);
    stall = null;
    if (state.connecting) set({ connecting: false });
  };
  /** play() gescheitert. AbortError = von uns selbst unterbrochen (anderer Sender, Pause, Stopp, Neuladen, während noch
   *  verbunden wurde) – keine Störung, sonst stünde „Gerade nicht erreichbar“, obwohl der neue Sender läuft. */
  const playFailed = (e: unknown) => {
    if ((e as { name?: unknown } | null)?.name === 'AbortError') return;
    if (stall) clearTimeout(stall);
    stall = null;
    set({ playing: false, connecting: false, error: true });
  };
  /** Ton erwartet, aber noch nicht da: „verbindet“, nach STALL_MS einmal neu versuchen (nur Radio), dann Störung */
  const connecting = () => {
    if (stall) clearTimeout(stall);
    if (!state.connecting) set({ connecting: true });
    stall = setTimeout(() => {
      stall = null;
      if (!state.playing || !state.connecting) return;
      const a = el();
      if (state.source === 'radio' && !retried) {
        retried = true;
        a.load();
        a.play().catch(playFailed);
        connecting();
      } else set({ playing: false, connecting: false, error: true });
    }, STALL_MS);
  };
  const el = (): AudioLike => {
    if (audio) return audio;
    audio = make();
    audio.volume = 0.5;
    // iOS lässt volume auf 1 stehen oder übernimmt es nur zum Schein ⇒ Regler ausblenden
    set({ volumeWorks: !appleTouch && Math.abs(audio.volume - 0.5) < 0.01 });
    audio.addEventListener('error', () => {
      if (stall) clearTimeout(stall);
      stall = null;
      if (state.source) set({ playing: false, connecting: false, error: true });
    });
    audio.addEventListener('playing', () => {
      retried = false;
      settle();
    });
    audio.addEventListener('waiting', () => {
      if (state.playing) connecting();
    });
    // Titel zu Ende ⇒ nächster; am Ende der Warteschlange anhalten
    audio.addEventListener('ended', () => {
      if (state.source === 'plex') {
        if (state.index + 1 < state.queue.length) api.next();
        else set({ playing: false });
      }
    });
    if (typeof audio.webkitShowPlaybackTargetPicker === 'function') {
      const a = audio;
      a.setAttribute('x-webkit-airplay', 'allow');
      set({ airplay: true });
      a.addEventListener('webkitcurrentplaybacktargetiswirelesschanged', () => {
        set({ wireless: a.webkitCurrentPlaybackTargetIsWireless === true });
        if (state.playing) connecting(); // Boxen gewechselt: bis Ton kommt, „verbindet“
      });
    }
    return audio;
  };
  /** Adresse setzen und abspielen (muss aus einem Tippen kommen: Safari spielt sonst nichts ab).
   *  Gleiche Adresse: neu laden, wenn es gestört war, nicht lief oder `restart` – sonst spielt Safari einen kaputten oder
   *  (beim Radio) veralteten Puffer weiter bzw. gar nichts. Läuft dieselbe Adresse schon fehlerfrei: nichts tun. */
  const start = (src: string, patch: Partial<RadioState>, restart = false) => {
    const a = el();
    if (a.src !== src && !a.src.endsWith(src)) a.src = src;
    else if (restart || state.error || !state.playing) a.load();
    set({ ...patch, playing: true, error: false });
    retried = false;
    connecting();
    a.play().catch(playFailed);
  };
  /** Plex-Titel: immer von vorn (auch derselbe – „Zurück“ beim ersten Titel, Tipp auf den laufenden) */
  const playAt = (queue: PlexTrack[], index: number) => {
    const t = queue[index];
    if (t) start(streamUrl(t.id), { source: 'plex', stationId: null, queue, index }, true);
  };
  const api = {
    get: () => state,
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    /** Sender starten */
    play(id: StationId) {
      const s = stationById(id);
      if (s) start(s.stream, { source: 'radio', stationId: id, queue: [], index: 0 });
    },
    /** Plex: Titel ab `index` abspielen (nicht abspielbare Formate werden übersprungen) */
    playTracks(tracks: PlexTrack[], index = 0) {
      const queue = tracks.filter((t) => t.playable);
      const from = tracks[index];
      playAt(queue, Math.max(0, from ? queue.indexOf(from) : 0));
    },
    resume() {
      if (state.source === 'radio' && state.stationId) api.play(state.stationId);
      else if (state.source === 'plex') {
        // nach einer Störung neu laden (sonst bleibt das Gerät still), nach einer Pause an derselben Stelle weiter
        if (state.error) el().load();
        set({ playing: true, error: false });
        connecting();
        el().play().catch(playFailed);
      }
    },
    pause() {
      audio?.pause();
      settle();
      set({ playing: false });
    },
    /** Stopp: Verbindung schließen (sonst lädt das Gerät weiter) */
    stop() {
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      settle();
      set({ ...EMPTY, playing: false, error: false });
    },
    /** Radio: nächster Sender der Liste; Plex: nächster Titel */
    next() {
      if (state.source === 'plex') {
        if (state.index + 1 < state.queue.length) playAt(state.queue, state.index + 1);
        return;
      }
      const i = STATIONS.findIndex((s) => s.id === state.stationId);
      api.play(STATIONS[(i + 1) % STATIONS.length]!.id);
    },
    /** Radio: voriger Sender; Plex: voriger Titel (beim ersten: von vorn) */
    prev() {
      if (state.source === 'plex') {
        playAt(state.queue, Math.max(0, state.index - 1));
        return;
      }
      const i = STATIONS.findIndex((s) => s.id === state.stationId);
      api.play(STATIONS[(i - 1 + STATIONS.length) % STATIONS.length]!.id);
    },
    /** Boxen suchen lassen (Safari meldet erst dann, ob AirPlay-Boxen da sind) */
    watchTargets() {
      el();
    },
    /** Apple-Auswahl der Boxen öffnen (muss aus einem Tippen kommen) */
    pickTarget() {
      el().webkitShowPlaybackTargetPicker?.();
    },
    setVolume(v: number) {
      const vol = Math.max(0, Math.min(100, Math.round(v)));
      el().volume = vol / 100;
      set({ volume: vol });
    },
  };
  return api;
}

/** Gleichmäßig gemischt (Fisher-Yates; sort mit Zufall bevorzugt manche Reihenfolgen) */
export function shuffled<T>(list: readonly T[], rnd: () => number = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export const playhead = createPlayhead();
export const radio = createRadio(
  () => playhead.watch(new Audio()),
  typeof navigator !== 'undefined' && isAppleTouch(navigator.userAgent, navigator.maxTouchPoints ?? 0),
);

/** Sperrbildschirm und Kontrollzentrum folgen dem Player (nowPlaying.ts) */
export const nowPlaying = bindNowPlaying(
  radio,
  typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : null,
  typeof MediaMetadata === 'undefined' ? undefined : MediaMetadata,
);
