// Herzschlag der Live-Verbindung (rein): Der Server schickt regelmäßig „ping“, die App merkt sich das letzte Lebenszeichen.
// Safari meldet eine still abgerissene Verbindung (WLAN-Wechsel, iPad aus dem Ruhezustand) oft nie als Fehler –
// bleibt der Herzschlag aus, baut die App die Verbindung selbst neu auf (src/hooks/live.ts).

/** Abstand der „ping“-Nachrichten vom Server */
export const LIVE_PING_MS = 25_000;
/** So lange ohne Lebenszeichen gilt die Verbindung als tot: zwei verpasste Pings plus Luft */
export const LIVE_STALE_MS = 2 * LIVE_PING_MS + 10_000;

/** Ist seit dem letzten Lebenszeichen (`lastSeen`, ms) zu viel Zeit vergangen? */
export const liveIsStale = (lastSeen: number, now: number, limit = LIVE_STALE_MS) => now - lastSeen > limit;
