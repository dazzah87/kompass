// Sperrbildschirm und Kontrollzentrum (iPhone, iPad, Mac): Titel, Cover und Knöpfe des Players. Hängt direkt am Player
// (nicht an der Bühne): stimmt also auch am iPhone mit zugeklapptem Player und nach einem Wechsel in den Kalender, wenn
// Plex von selbst zum nächsten Titel springt. Ohne Media Session (ältere Browser): nichts.
import { stationById } from '../../../../shared/addons/music/home';
import { plexCoverUrl } from '../apiPlex';
import type { RadioState } from './radio';

export interface NowMeta {
  title: string;
  artist: string;
  album: string;
  cover: string | null;
}
type Player = {
  get: () => RadioState;
  subscribe: (f: () => void) => () => void;
  resume: () => void;
  pause: () => void;
  next: () => void;
  prev: () => void;
};
type Session = Pick<MediaSession, 'setActionHandler'> & { metadata: MediaMetadata | null };

/** Was der Sperrbildschirm zeigt. `onAir`: „Interpret – Titel“ beim Radio, nur für den Sender, zu dem es gehört. */
export function nowMeta(s: RadioState, onAir: { stationId: string; line: string } | null): NowMeta | null {
  if (s.source === 'plex') {
    const t = s.queue[s.index];
    return t ? { title: t.title, artist: t.artist ?? '', album: t.album ?? '', cover: t.cover } : null;
  }
  const st = s.source === 'radio' ? stationById(s.stationId) : undefined;
  if (!st) return null;
  return { title: st.name, artist: onAir?.stationId === st.id ? onAir.line : '', album: '', cover: null };
}

export function bindNowPlaying(player: Player, ms: Session | null, Meta: typeof MediaMetadata | undefined) {
  let onAir: { stationId: string; line: string } | null = null;
  let shown = '';
  const set = (a: MediaSessionAction, f: (() => void) | null) => {
    try {
      ms?.setActionHandler(a, f);
    } catch {
      /* Aktion unbekannt (ältere Safari) */
    }
  };
  const apply = () => {
    if (!ms || !Meta) return;
    const s = player.get();
    const m = nowMeta(s, onAir);
    const key = JSON.stringify(m);
    if (key !== shown) {
      shown = key;
      const artwork = m?.cover ? [{ src: new URL(plexCoverUrl(m.cover), location.href).href, sizes: '300x300' }] : [];
      ms.metadata = m ? new Meta({ title: m.title, artist: m.artist, album: m.album, artwork }) : null;
    }
    set('play', player.resume);
    set('pause', player.pause);
    set('nexttrack', s.source === 'radio' || (s.source === 'plex' && s.index + 1 < s.queue.length) ? player.next : null);
    set('previoustrack', s.source ? player.prev : null);
  };
  player.subscribe(apply);
  return {
    /** Radio „Läuft gerade“ (kommt aus der Abfrage in usePlayer) – null = nichts bekannt */
    setOnAir(stationId: string | null, line: string | null) {
      onAir = stationId && line ? { stationId, line } : null;
      apply();
    },
  };
}
