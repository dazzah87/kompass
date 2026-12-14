// API-Ergänzung: HomeKit-Karte „Plexamp“ (server/routes/plex.ts, Anschluss src/apiClient.ts – Typen kommen aus dem Server).
import { client, ok } from './apiClient';

export const plexApi = {
  home: () => ok(client.home.plex.$get()),
  status: () => ok(client.plex.$get()),
  connect: (url: string, token: string) => ok(client.plex.connect.$post({ json: { url, token } })),
  disconnect: () => ok(client.plex.$delete()),
};
export const plexCoverUrl = (key: string) => `/api/home/plex/cover/${encodeURIComponent(key)}`;
