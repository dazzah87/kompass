// Sperrbildschirm und Kontrollzentrum (iPhone, iPad, Mac): Titel, Cover und Knöpfe des Players. Ohne Media Session: nichts.
import { useEffect } from 'react';
import { plexCoverUrl } from '../../apiPlex';
import type { Player } from './usePlayer';

export function useMediaSession(p: Player) {
  const ms = typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : null;
  const cover = p.track?.cover ?? null;
  useEffect(() => {
    if (!ms || typeof MediaMetadata === 'undefined') return;
    ms.metadata = p.title ? new MediaMetadata({
      title: p.title, artist: p.track?.artist ?? p.line ?? '', album: p.track?.album ?? '',
      artwork: cover ? [{ src: new URL(plexCoverUrl(cover), location.href).href, sizes: '300x300' }] : [],
    }) : null;
  }, [ms, p.title, p.line, p.track, cover]);
  useEffect(() => {
    if (!ms) return;
    const set = (a: MediaSessionAction, f: (() => void) | null) => { try { ms.setActionHandler(a, f); } catch { /* Aktion unbekannt (ältere Safari) */ } };
    set('play', p.play); set('pause', p.pause); set('nexttrack', p.canNext ? p.next : null); set('previoustrack', p.canPrev ? p.prev : null);
  });
}
