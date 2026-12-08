// Zeitlimit für Anfragen an den Kompass-Rechner: Schläft der Rechner oder hängt die Verbindung (WLAN weg, Safari hält
// eine tote Verbindung), wartet fetch sonst endlos – Knöpfe bleiben „beschäftigt“, der „Letzte Stand“ greift nie.
// Server-Abrufe bei Google & Co. brauchen höchstens 30 s (server/net.ts) – das Limit liegt deutlich darüber.

export const REQUEST_TIMEOUT_MS = 45_000;

/** fetch mit Zeitlimit bis zur Antwort (Kopfzeilen; das Lesen des Inhalts danach zählt nicht mit).
 *  Abgelaufen ⇒ TypeError wie bei „keine Verbindung“, damit die App es wie einen Netzfehler behandelt. */
export async function fetchWithin(input: RequestInfo | URL, init: RequestInit = {}, ms = REQUEST_TIMEOUT_MS, f: typeof fetch = fetch): Promise<Response> {
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), ms);
  const signal = init.signal ? AbortSignal.any([init.signal, limit.signal]) : limit.signal;
  try {
    return await f(input, { ...init, signal });
  } catch (e) {
    if (limit.signal.aborted && !init.signal?.aborted) throw new TypeError(`Network request failed: keine Antwort nach ${ms / 1000} s`, { cause: e });
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
