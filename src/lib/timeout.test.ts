import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWithin, REQUEST_TIMEOUT_MS, timeoutFor, WRITE_TIMEOUT_MS } from './timeout';
import { isNetworkError } from './swUpdate';

/** fetch, das erst antwortet, wenn `answer` aufgerufen wird – und wie der Browser auf Abbruch reagiert */
function hanging() {
  let answer: () => void = () => {};
  const f = vi.fn(
    (_: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        answer = () => resolve(new Response('{}'));
        init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
      }),
  );
  return { f: f as unknown as typeof fetch, answer: () => answer() };
}

describe('fetchWithin (Zeitlimit für Anfragen)', () => {
  it('Lesen 45 s, Ändern 2 Min. (Server ruft dabei evtl. mehrfach Google & Co. ab)', () => {
    expect(timeoutFor()).toBe(REQUEST_TIMEOUT_MS);
    expect(timeoutFor('get')).toBe(REQUEST_TIMEOUT_MS);
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) expect(timeoutFor(m)).toBe(WRITE_TIMEOUT_MS);
    expect(WRITE_TIMEOUT_MS).toBeGreaterThan(3 * 30_000);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keine Antwort im Zeitlimit ⇒ Netzfehler (wie „keine Verbindung“)', async () => {
    vi.useFakeTimers();
    const { f } = hanging();
    const p = fetchWithin('/api/todos', {}, 1000, f);
    const err = p.catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(1000);
    const e = await err;
    expect(e).toBeInstanceOf(TypeError);
    expect(isNetworkError(e)).toBe(true);
  });

  it('Antwort rechtzeitig ⇒ normal, Zeitgeber aufgeräumt (Gegenprobe)', async () => {
    vi.useFakeTimers();
    const { f, answer } = hanging();
    const p = fetchWithin('/api/todos', {}, 1000, f);
    await vi.advanceTimersByTimeAsync(500);
    answer();
    expect((await p).ok).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('eigener Abbruch bleibt ein Abbruch (kein Netzfehler)', async () => {
    const own = new AbortController();
    const { f } = hanging();
    const p = fetchWithin('/api/todos', { signal: own.signal }, 1000, f);
    own.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('iPadOS 16: ohne AbortSignal.any (erst ab 17.4) – eigener Abbruch greift trotzdem', async () => {
    vi.stubGlobal('AbortSignal', Object.assign(Object.create(AbortSignal), { any: undefined }));
    try {
      const own = new AbortController();
      const { f } = hanging();
      const p = fetchWithin('/api/todos', { signal: own.signal }, 1000, f);
      own.abort();
      await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
