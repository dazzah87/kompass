// Test-Hilfe: fetch durch eine Liste fester Antworten ersetzen (z. B. Cookidoo). Merkt sich jede Anfrage.
import { vi } from 'vitest';

export interface Seen {
  method: string;
  url: string;
  body: string;
  headers: Record<string, string>;
}
type Reply = Response | ((s: Seen) => Response);

export function fakeFetch(routes: [RegExp, Reply][]) {
  const seen: Seen[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL, init: RequestInit = {}) => {
      const s: Seen = {
        method: init.method ?? 'GET',
        url: String(input),
        body: init.body ? String(init.body) : '',
        headers: Object.fromEntries(new Headers(init.headers).entries()),
      };
      seen.push(s);
      const hit = routes.find(([re]) => re.test(`${s.method} ${s.url}`));
      if (!hit) return new Response('{}', { status: 404 });
      if (typeof hit[1] === 'function') return hit[1](s);
      // neue Antwort statt clone(): Abbrechen eines geteilten Körpers wartet sonst auf beide Hälften
      return new Response(await hit[1].clone().text(), { status: hit[1].status, headers: hit[1].headers });
    }),
  );
  return seen;
}

export const ok = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
