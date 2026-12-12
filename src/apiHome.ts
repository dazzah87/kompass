// API-Ergänzung: Bereich „Home“ (gleicher Vertrag wie src/api.ts, Anschluss src/apiClient.ts – Typen kommen aus dem Server).
import type { Appliance, HomeProvider, HomeStatus, SonosView } from '../shared/home';
import { client, ok } from './apiClient';

export type SonosAction = { action: 'play' | 'pause' | 'next' } | { action: 'volume'; volume: number } | { action: 'station'; station: string };

export const homeApi = {
  status: () => ok(client.home.status.$get()) as Promise<HomeStatus>,
  sonos: () => ok(client.home.sonos.$get()) as Promise<SonosView>,
  command: (roomId: string, a: SonosAction) => ok(client.home.sonos[':roomId'].$post({ param: { roomId }, json: a })),
  /** `at` auf die Uhr dieses Geräts umgerechnet (Uhren von iPad und Kompass-Rechner können abweichen) */
  appliances: async (): Promise<Appliance[]> => {
    const r = (await ok(client.home.appliances.$get())) as { now: number; items: Appliance[] };
    return r.items.map((a) => ({ ...a, at: Date.now() - (r.now - a.at) }));
  },
  disconnect: (provider: HomeProvider) => ok(client.home.oauth[':provider'].$delete({ param: { provider } })),
};
export const logoUrl = (stationId: string) => `/api/home/logo/${encodeURIComponent(stationId)}`;
export const connectUrl = (provider: HomeProvider) => `/api/home/oauth/${provider}/start`;
