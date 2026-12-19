// Bedienfeld des Players auf diesem Gerät (im Browser); per AirPlay geht der Ton auf Boxen. Quelle Radio oder Plex.
import { useEffect, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { stationById, type Station, type StationId } from '../../../../shared/addons/music/home';
import type { PlexTrack } from '../../../../shared/addons/music/plex';
import { onAirApi } from '../apiHome';
import { lastStation, rememberStation } from '../lib/lastStation';
import { radio, type Source } from '../lib/radio';

export interface Player {
  source: Source | null;
  station: Station | undefined;
  track: PlexTrack | null;
  /** Große Zeile (Sender bzw. Titel) und Zeile darunter (Interpret – Titel bzw. Interpret · Album) */
  title: string | null;
  line: string | null;
  playing: boolean;
  error: boolean;
  /** gestartet, aber noch kein Ton: „Verbinde …“ (mit Boxen) statt der Zeile darunter */
  connecting: string | null;
  volume: number | null;
  play: () => void;
  pause: () => void;
  stop: () => void;
  next: () => void;
  prev: () => void;
  canNext: boolean;
  canPrev: boolean;
  start: (id: StationId) => void;
  setVolume: (v: number) => void;
  /** Solange nichts geladen ist: der zuletzt gehörte Sender dieses Geräts (Play startet ihn) */
  last: Station | undefined;
  /** nur in Safari (dort gibt es die Auswahl der AirPlay-Boxen) */
  airplay: { wireless: boolean; pick: () => void } | null;
}

export function usePlayer(): Player {
  const s = useSyncExternalStore(radio.subscribe, radio.get);
  const station = s.source === 'radio' ? stationById(s.stationId) : undefined;
  const track = s.source === 'plex' ? (s.queue[s.index] ?? null) : null;
  const id = s.playing ? station?.id : undefined;
  const on = useQuery({
    queryKey: ['home', 'onair', id],
    queryFn: () => onAirApi(id!),
    enabled: !!id,
    refetchInterval: 20_000,
    retry: false,
  });
  useEffect(() => {
    if (id) rememberStation(id);
  }, [id]);
  const last = s.source ? undefined : lastStation();
  const onAir = id && on.data?.title ? [on.data.artist, on.data.title].filter(Boolean).join(' – ') : null;
  return {
    source: s.source,
    station,
    track,
    title: track?.title ?? station?.name ?? null,
    line: track ? [track.artist, track.album].filter(Boolean).join(' · ') || null : onAir,
    playing: s.playing,
    error: s.error,
    connecting: s.playing && s.connecting ? (s.wireless ? 'Verbinde mit Boxen …' : 'Verbinde …') : null,
    volume: s.volumeWorks ? s.volume : null,
    canNext: s.source === 'radio' || (s.source === 'plex' && s.index + 1 < s.queue.length),
    canPrev: !!s.source,
    airplay: s.airplay ? { wireless: s.wireless, pick: () => radio.pickTarget() } : null,
    last,
    play: () => (last ? radio.play(last.id) : radio.resume()),
    pause: () => radio.pause(),
    stop: () => radio.stop(),
    next: () => radio.next(),
    prev: () => radio.prev(),
    start: (sid) => radio.play(sid),
    setVolume: (v) => radio.setVolume(v),
  };
}
