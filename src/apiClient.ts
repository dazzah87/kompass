// Anschluss an die Server-API: Fehler, Zeitlimit, Eltern-PIN, App-Stand. Die Aufrufe selbst stehen in src/api.ts und src/apiFamily.ts.
import { withPin } from './lib/pinGate';
import { markContact } from './lib/contact';
import { fetchWithin, timeoutFor } from './lib/timeout';
import { hc, type ClientResponse } from 'hono/client';
import type { SuccessStatusCode } from 'hono/utils/http-status';
import type { ApiType } from '../server/routes/index.ts';
import { APP_HEADER, MODE_HEADER } from '../shared/app';
import { appTag } from './lib/version';

export class ApiError extends Error {
  readonly status: number;
  readonly data?: unknown;
  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

/** Loeschen (auch „Termin entfaellt“) darf das Schliessen der Seite ueberleben – kleine Anfragen ohne grossen Inhalt */
export const keepsAlive = (method: string, path: string) =>
  method === 'DELETE' || (method === 'POST' && /^\/(events\/[^/]+\/skip|sync\/events\/delete)$/.test(path));

/** Eigener App-Stand (fehlt in Unit-Tests ohne Vite) */
const OWN_TAG = typeof __APP_VERSION__ === 'string' ? appTag({ version: __APP_VERSION__, ...__APP_GIT__ }) : null;

/** Vom Home-Bildschirm geöffnet? (iOS: navigator.standalone, sonst display-mode) */
const standalone = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true ||
  (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);

/** Jede Anfrage an die API – auch große ohne hono-Client (Fotos hochladen): PIN, Zeitlimit, App-Stand, Kontakt */
export function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : String(input), location.origin);
  // Ausstehendes Loeschen (Rueckgaengig-Frist) soll auch beim Schliessen der App ankommen. Nur dafuer:
  // Browser erlauben zusammen hoechstens 64 KB solcher Anfragen gleichzeitig.
  // Wand-iPad: „Nur mit Eltern-PIN“ ⇒ nach der PIN fragen und wiederholen (src/lib/pinGate.ts)
  // jede Antwort (auch eine Fehlermeldung) heißt: Kompass-Rechner erreichbar ⇒ für „Stand von …“ merken
  // eigenen Stand mitschicken: Einstellungen → Verwaltung → Zustand zeigt die Version je Gerät
  // Zeitlimit: hängt die Verbindung, gilt das als Netzfehler (src/lib/timeout.ts)
  const headers = new Headers(init?.headers);
  if (OWN_TAG) headers.set(APP_HEADER, OWN_TAG);
  headers.set(MODE_HEADER, standalone() ? 'app' : 'browser');
  return withPin(() =>
    fetchWithin(
      input,
      { ...init, headers, credentials: 'same-origin', keepalive: keepsAlive(init?.method ?? 'GET', url.pathname.replace(/^\/api/, '')) },
      timeoutFor(init?.method),
    ).then((res) => {
      markContact();
      return res;
    }),
  );
}

/** Für Ergänzungen in eigenen Dateien (z. B. `src/apiFamily.ts`), damit diese hier klein bleibt */
export const client = hc<ApiType>('/api', { fetch: apiFetch });

/** Erfolgs-Antwort einer Route (Fehler-Antworten wie {error} fallen heraus) */
type Ok<R> = R extends ClientResponse<infer T, infer S, infer _F> ? (S extends SuccessStatusCode ? T : never) : never;

/** Antwort lesen; bei Fehler ApiError mit der Meldung des Servers */
export const ok = async <R extends ClientResponse<unknown, number, string>>(call: Promise<R>) => read(await call) as Promise<Ok<R>>;
export async function read(res: Response | ClientResponse<unknown, number, string>): Promise<unknown> {
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `HTTP ${res.status}`, data);
  return data;
}
