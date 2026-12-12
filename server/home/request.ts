// Anfrage an Sonos/Home Connect mit gültigem Token: rechtzeitig erneuern (je Dienst nur einmal gleichzeitig),
// bei 401 einmal erneuern und wiederholen. Fehler kommen als HomeError mit verständlichem Text.
import type { HomeProvider } from '../../shared/home.ts';
import { save } from '../store.ts';
import { linkOf } from './links.ts';
import { HomeError, refresh } from './oauth.ts';

const refreshing = new Map<HomeProvider, Promise<void>>();
function refreshOnce(p: HomeProvider): Promise<void> {
  let r = refreshing.get(p);
  if (!r) {
    const link = linkOf(p);
    if (!link) return Promise.reject(new HomeError('Nicht verbunden', 409, true));
    r = refresh(p, link).then(() => save()).finally(() => refreshing.delete(p)); // neue Tokens sofort speichern
    refreshing.set(p, r);
  }
  return r;
}

const HEADERS: Record<HomeProvider, Record<string, string>> = {
  sonos: { 'Content-Type': 'application/json' },
  // Home Connect: eigene Medienart, Texte auf Deutsch
  homeconnect: { Accept: 'application/vnd.bsh.sdk.v1+json', 'Accept-Language': 'de-DE' },
};

/** Antwort als JSON (leer ⇒ {}); `raw`: Antwort selbst zurück (Ereignis-Strom) */
export async function homeFetch(p: HomeProvider, url: string, init: RequestInit & { raw?: boolean } = {}): Promise<Response> {
  const call = async () => {
    const link = linkOf(p);
    if (!link?.secret.accessToken) throw new HomeError('Nicht verbunden', 409, true);
    return fetch(url, { ...init, headers: { ...HEADERS[p], ...init.headers, Authorization: `Bearer ${link.secret.accessToken}` }, signal: init.signal ?? AbortSignal.timeout(15_000) });
  };
  if ((linkOf(p)?.secret.expiresAt ?? 0) < Date.now() + 60_000) await refreshOnce(p);
  let res = await call();
  if (res.status === 401) { await refreshOnce(p); res = await call(); }
  if (res.ok) return res;
  await res.body?.cancel().catch(() => undefined);
  if (res.status === 401 || res.status === 403) throw new HomeError('Zugang abgelehnt – bitte in den Einstellungen neu verbinden', 401, true);
  if (res.status === 429) throw new HomeError('Gerade zu viele Anfragen – gleich noch einmal versuchen', 429);
  if (res.status === 404) throw new HomeError('nicht gefunden', 404);
  throw new HomeError(`Dienst antwortet nicht wie erwartet (${res.status})`, 502);
}

export const homeJson = async <T>(p: HomeProvider, url: string, init?: RequestInit): Promise<T> => {
  const text = await (await homeFetch(p, url, init)).text();
  return (text ? JSON.parse(text) : {}) as T;
};
