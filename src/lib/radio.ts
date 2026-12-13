// Radio auf diesem Gerät (ein <audio> für die ganze App: läuft weiter, wenn man den Bereich wechselt).
// iPad/iPhone: Lautstärke lässt sich nicht per Seite ändern (nur mit den Tasten am Gerät) – `volumeWorks` sagt das der Karte.
// AirPlay: nur Safari kennt die Boxen-Auswahl (webkitShowPlaybackTargetPicker); `airplay` sagt, ob gerade Boxen da sind,
// `wireless`, ob der Ton schon über AirPlay läuft. Andere Browser: beides false, Knopf bleibt weg.
import { stationById, type StationId } from '../../shared/home';

export interface RadioState { stationId: StationId | null; playing: boolean; volume: number; volumeWorks: boolean; error: boolean; airplay: boolean; wireless: boolean }
type AudioLike = Pick<HTMLAudioElement, 'src' | 'volume' | 'play' | 'pause' | 'removeAttribute' | 'load' | 'addEventListener' | 'setAttribute'> & {
  /** nur Safari */ webkitShowPlaybackTargetPicker?: () => void;
  /** nur Safari */ webkitCurrentPlaybackTargetIsWireless?: boolean;
};

export function createRadio(make: () => AudioLike) {
  let audio: AudioLike | null = null;
  let state: RadioState = { stationId: null, playing: false, volume: 50, volumeWorks: true, error: false, airplay: false, wireless: false };
  const subs = new Set<() => void>();
  const set = (patch: Partial<RadioState>) => { state = { ...state, ...patch }; subs.forEach((f) => f()); };
  const el = () => {
    if (audio) return audio;
    audio = make();
    audio.volume = 0.5;
    // iOS lässt volume auf 1 stehen ⇒ Regler ausblenden
    set({ volumeWorks: Math.abs(audio.volume - 0.5) < 0.01 });
    audio.addEventListener('error', () => { if (state.stationId) set({ playing: false, error: true }); });
    if (typeof audio.webkitShowPlaybackTargetPicker === 'function') {
      const a = audio;
      a.setAttribute('x-webkit-airplay', 'allow');
      a.addEventListener('webkitplaybacktargetavailabilitychanged', (e) => set({ airplay: (e as Event & { availability?: string }).availability === 'available' }));
      a.addEventListener('webkitcurrentplaybacktargetiswirelesschanged', () => set({ wireless: a.webkitCurrentPlaybackTargetIsWireless === true }));
    }
    return audio;
  };
  return {
    get: () => state,
    subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
    /** Sender starten (muss aus einem Tippen kommen: Safari spielt sonst nichts ab) */
    play(id: StationId) {
      const s = stationById(id);
      if (!s) return;
      const a = el();
      if (state.stationId !== id || !a.src) a.src = s.stream;
      set({ stationId: id, playing: true, error: false });
      a.play().catch(() => set({ playing: false, error: true }));
    },
    resume() { if (state.stationId) this.play(state.stationId); },
    pause() { audio?.pause(); set({ playing: false }); },
    /** Stopp: Verbindung zum Stream schließen (sonst lädt das Gerät weiter) */
    stop() {
      if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
      set({ stationId: null, playing: false, error: false });
    },
    /** Boxen suchen lassen (Safari meldet erst dann, ob AirPlay-Boxen da sind) */
    watchTargets() { el(); },
    /** Apple-Auswahl der Boxen öffnen (muss aus einem Tippen kommen) */
    pickTarget() { el().webkitShowPlaybackTargetPicker?.(); },
    setVolume(v: number) { const vol = Math.max(0, Math.min(100, Math.round(v))); el().volume = vol / 100; set({ volume: vol }); },
  };
}

export const radio = createRadio(() => new Audio());
