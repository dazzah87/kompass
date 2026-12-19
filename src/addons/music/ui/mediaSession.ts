// Bühne ⇒ Sperrbildschirm: reicht nur noch „Läuft gerade“ beim Radio weiter; Titel, Cover und Knöpfe setzt der Player
// selbst (src/addons/music/lib/nowPlaying.ts), auch wenn die Bühne gerade nicht zu sehen ist.
import { useEffect } from 'react';
import { nowPlaying } from '../lib/radio';
import type { Player } from './usePlayer';

export function useMediaSession(p: Player) {
  const stationId = p.station?.id ?? null;
  const line = p.source === 'radio' ? p.line : null;
  useEffect(() => {
    nowPlaying.setOnAir(stationId, line);
  }, [stationId, line]);
}
