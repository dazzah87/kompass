// Retry-After aus einer Antwort von Google/Microsoft lesen (genutzt von adapter.ts, ausgewertet in backoff.ts).

/** Retry-After: Sekunden oder HTTP-Datum (RFC 9110, 10.2.3) */
export function retryAfterMs(header: string | null, now = Date.now()): number | undefined {
  if (!header) return undefined;
  if (/^\d+$/.test(header.trim())) return Number(header) * 1000;
  const at = Date.parse(header);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}
