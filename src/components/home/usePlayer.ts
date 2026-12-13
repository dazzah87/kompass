// Ein Bedienfeld für beides: Sonos-Raum (über den Kompass-Rechner) oder „Dieses Gerät“ (Radio im Browser).
// Die Wahl des Raums merkt sich jedes Gerät selbst.
import { useState, useSyncExternalStore } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { nextStation, stationById, type Station, type StationId } from '../../../shared/home';
import { homeApi, type SonosAction } from '../../apiHome';
import { useSonos } from '../../hooks';
import { radio } from '../../lib/radio';

export const LOCAL = 'local';
const KEY = 'pk.homeRoom';

export interface Player {
  rooms: { id: string; name: string }[]; room: string; setRoom: (id: string) => void;
  station: Station | undefined; title: string | null; subtitle: string | null; playing: boolean;
  volume: number | null; error: string | null;
  /** Was läuft, ist gerade nicht bekannt (Sonos antwortet für den Raum nicht) – nicht „nichts läuft“ */
  unknown: boolean;
  play: () => void; pause: () => void; stop: () => void; next: () => void; start: (id: StationId) => void; setVolume: (v: number) => void;
  canNext: boolean;
  /** nur „Dieses Gerät“ in Safari mit AirPlay-Boxen in der Nähe */
  airplay: { wireless: boolean; pick: () => void } | null;
}

export function usePlayer(sonosOn: boolean): Player {
  const qc = useQueryClient();
  const sonos = useSonos(sonosOn);
  const local = useSyncExternalStore(radio.subscribe, radio.get);
  const [picked, setPicked] = useState(() => localStorage.getItem(KEY));
  const list = sonos.data?.rooms ?? [];
  const playingRoom = list.find((r) => r.state === 'playing');
  const room = picked === LOCAL || list.some((r) => r.id === picked) ? picked! : playingRoom?.id ?? list[0]?.id ?? LOCAL;
  const sr = list.find((r) => r.id === room);
  const cmd = useMutation({
    mutationFn: (a: SonosAction) => homeApi.command(room, a),
    onSettled: () => qc.invalidateQueries({ queryKey: ['home', 'sonos'] }),
  });
  const send = (a: SonosAction) => { sonos.touch(); cmd.mutate(a); };
  const setRoom = (id: string) => { localStorage.setItem(KEY, id); setPicked(id); sonos.touch(); };
  const rooms = [...list.map((r) => ({ id: r.id, name: r.name })), { id: LOCAL, name: 'Dieses Gerät' }];

  if (!sr) {
    const station = stationById(local.stationId);
    return {
      rooms, room: LOCAL, setRoom, station, title: station?.name ?? null, subtitle: local.error ? 'Sender gerade nicht erreichbar' : null,
      playing: local.playing, volume: local.volumeWorks ? local.volume : null, error: null, unknown: false, canNext: !!station,
      airplay: local.airplay ? { wireless: local.wireless, pick: () => radio.pickTarget() } : null,
      play: () => radio.resume(), pause: () => radio.pause(), stop: () => radio.stop(),
      next: () => radio.play(nextStation(local.stationId).id), start: (id) => radio.play(id), setVolume: (v) => radio.setVolume(v),
    };
  }
  const station = stationById(sr.stationId);
  const loaded = sr.title !== null;
  return {
    rooms, room, setRoom, station, title: sr.title, subtitle: sr.subtitle,
    playing: sr.state === 'playing' || sr.state === 'buffering', volume: sr.fixedVolume ? null : sr.volume,
    error: (cmd.error as Error | null)?.message ?? sonos.data?.error ?? (sonos.error as Error | null)?.message ?? sr.error ?? null,
    unknown: !!sr.error && sr.title === null,
    canNext: loaded, airplay: null,
    // Radio auf Sonos steht nach Pause auf „idle“: Weiterspielen heißt dann, den Sender neu zu laden
    play: () => send(station && sr.state === 'idle' ? { action: 'station', station: station.id } : { action: 'play' }),
    pause: () => send({ action: 'pause' }), stop: () => send({ action: 'pause' }), // Sonos kennt kein Stopp
    next: () => send(station ? { action: 'station', station: nextStation(station.id).id } : { action: 'next' }),
    start: (id) => send({ action: 'station', station: id }),
    setVolume: (v) => send({ action: 'volume', volume: v }),
  };
}
