// API-Ergänzung: Plex-Musik im Bereich „Musik“ (server/addons/music/routes/plex.ts, Anschluss src/apiClient.ts – Typen kommen aus dem Server).
import type { PlexKind, PlexSort } from '../../../shared/addons/music/plex';
import { client, ok } from '../../apiClient';

export const plexApi = {
  home: () => ok(client.home.plex.$get()),
  browse: (kind: PlexKind, sort: PlexSort = 'title') => ok(client.home.plex.browse[':kind'].$get({ param: { kind }, query: { sort } })),
  open: (kind: PlexKind, id: string) => ok(client.home.plex.open[':kind'][':id'].$get({ param: { kind, id } })),
  search: (q: string) => ok(client.home.plex.search.$get({ query: { q } })),
  status: () => ok(client.plex.$get()),
  connect: (url: string, token: string) => ok(client.plex.connect.$post({ json: { url, token } })),
  disconnect: () => ok(client.plex.$delete()),
};
export const plexCoverUrl = (key: string) => `/api/home/plex/cover/${encodeURIComponent(key)}`;
