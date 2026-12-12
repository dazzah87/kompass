// Daten für „Home“: Status der Verbindungen, Sonos-Räume (nur abgefragt, solange „Home“ offen ist), Hausgeräte (live).
import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { homeApi } from '../apiHome';

const ACTIVE_MS = 3 * 60_000;
export const HOME_KEYS = [['home']];

export const useHomeStatus = () => useQuery({ queryKey: ['home', 'status'], queryFn: homeApi.status });
export const useAppliances = (enabled: boolean) => useQuery({ queryKey: ['home', 'appliances'], queryFn: homeApi.appliances, enabled });

/** Sonos: nach dem letzten Tippen 3 Min. alle 10 s, danach jede Minute; im Hintergrund gar nicht (Tageslimit bei Sonos) */
export function useSonos(enabled: boolean) {
  const touched = useRef(Date.now());
  const q = useQuery({
    queryKey: ['home', 'sonos'], queryFn: homeApi.sonos, enabled,
    refetchInterval: () => (Date.now() - touched.current < ACTIVE_MS ? 10_000 : 60_000),
  });
  return { ...q, touch: () => { touched.current = Date.now(); } };
}
