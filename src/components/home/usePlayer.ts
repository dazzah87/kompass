// Bedienfeld fürs Radio auf diesem Gerät (im Browser); per AirPlay geht der Ton auf Boxen.
import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { nextStation, stationById, type OnAir, type Station, type StationId } from '../../../shared/home';
import { onAirApi } from '../../apiHome';
import { radio } from '../../lib/radio';

export interface Player {
  station: Station | undefined; title: string | null; subtitle: string | null; playing: boolean;
  volume: number | null;
  /** Interpret und Titel, wenn der Sender sie mitschickt */
  onAir: OnAir | null;
  play: () => void; pause: () => void; stop: () => void; next: () => void; start: (id: StationId) => void; setVolume: (v: number) => void;
  canNext: boolean;
  /** nur in Safari (dort gibt es die Auswahl der AirPlay-Boxen) */
  airplay: { wireless: boolean; pick: () => void } | null;
}

export function usePlayer(): Player {
  const local = useSyncExternalStore(radio.subscribe, radio.get);
  const station = stationById(local.stationId);
  const id = local.playing ? station?.id : undefined;
  const on = useQuery({ queryKey: ['home', 'onair', id], queryFn: () => onAirApi(id!), enabled: !!id, refetchInterval: 20_000, retry: false });
  return {
    onAir: id && on.data?.title ? on.data : null,
    station, title: station?.name ?? null, subtitle: local.error ? 'Sender gerade nicht erreichbar' : null,
    playing: local.playing, volume: local.volumeWorks ? local.volume : null, canNext: !!station,
    airplay: local.airplay ? { wireless: local.wireless, pick: () => radio.pickTarget() } : null,
    play: () => radio.resume(), pause: () => radio.pause(), stop: () => radio.stop(),
    next: () => radio.play(nextStation(local.stationId).id), start: (id) => radio.play(id), setVolume: (v) => radio.setVolume(v),
  };
}
