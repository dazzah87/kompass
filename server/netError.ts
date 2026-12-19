// Netzfehler erkennen – eine Stelle für alle Abrufe (Kalender, Cookidoo, Plex, Feiertage, Vorlesen …), genutzt über
// errorKind/userText (server/errorKind.ts) und den Abgleich.

/** Netz-/Technikfehler (fetch: TypeError "fetch failed"; Node-Netzfehler tragen einen code: ENOTFOUND, ECONNRESET, …).
 *  Andere TypeErrors sind Programmfehler – die sollen sichtbar bleiben, nicht als „Anbieter nicht erreichbar“ verschwinden.
 *  Das gilt auch für Node-Fehler wie ERR_INVALID_URL (kaputte Adresse vom Anbieter) oder ERR_INVALID_ARG_TYPE. */
export const isNetworkError = (e: unknown) =>
  (e instanceof TypeError && e.message === 'fetch failed') ||
  (e instanceof Error && e.name === 'TimeoutError') ||
  (e instanceof Error && 'code' in e && !String(e.code).startsWith('ERR_INVALID'));
