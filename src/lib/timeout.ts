// Zeitlimit für Anfragen an den Kompass-Rechner: Schläft der Rechner oder hängt die Verbindung (WLAN weg, Safari hält
// eine tote Verbindung), wartet fetch sonst endlos – Knöpfe bleiben „beschäftigt“, der „Letzte Stand“ greift nie.
// Lesen (GET): 45 s – Wiederholen schadet nicht. Ändern (POST, PUT …): 2 Min., weil der Server dabei mehrere Abrufe bei
// Google & Co. nacheinander machen kann (je bis 30 s, server/net.ts) und ein zu früh abgebrochenes Ändern beim
// Wiederholen doppelt ankäme (z. B. ein iCloud-Konto zweimal verbunden).

export const REQUEST_TIMEOUT_MS = 45_000;
export const WRITE_TIMEOUT_MS = 120_000;

/** Zeitlimit je Art der Anfrage */
export const timeoutFor = (method = 'GET') => (/^(GET|HEAD)$/i.test(method) ? REQUEST_TIMEOUT_MS : WRITE_TIMEOUT_MS);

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
