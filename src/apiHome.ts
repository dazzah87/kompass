// API-Ergänzung: Bereich „Musik“ – Senderlogos und „Läuft gerade“ (holt der Kompass-Rechner, server/routes/home.ts).
import type { OnAir } from '../shared/home';
import type { NewsFeed } from '../shared/news';
import { client, ok } from './apiClient';

export const logoUrl = (stationId: string) => `/api/home/logo/${encodeURIComponent(stationId)}`;
export const onAirApi = (id: string) => ok(client.home.onair[':id'].$get({ param: { id } })) as Promise<OnAir>;
export const newsApi = (id: string) => ok(client.home.news[':id'].$get({ param: { id } })) as Promise<NewsFeed>;
