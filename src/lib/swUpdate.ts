// Neue Kompass-Version auf allen Geräten: nach einem Neustart des Kompass-Rechners (npm run update) und stündlich nachsehen,
// dann neu laden – aber erst, wenn gerade niemand tippt oder ein Fenster offen hat.

/** So oft fragt die App beim Kompass-Rechner nach einer neuen Version */
export const UPDATE_CHECK_MS = 60 * 60_000;
/** Erst neu laden, wenn so lange niemand das Gerät berührt hat */
export const IDLE_BEFORE_RELOAD_MS = 2 * 60_000;
/** Noch beschäftigt? Dann so viel später erneut versuchen */
export const RELOAD_RETRY_MS = 30_000;

/** Seite gerade erst (neu) geladen: dann sofort die neue Version zeigen statt erst die alte */
export const JUST_LOADED_MS = 15_000;

/** Jetzt neu laden? Nur ohne offenes Fenster/Eingabefeld – direkt nach dem Öffnen sofort, sonst nach einer Ruhepause. */
export const reloadNow = (now: number, lastInput: number, busy: boolean, loadedAt = -Infinity) =>
  !busy && (now - loadedAt < JUST_LOADED_MS || now - lastInput >= IDLE_BEFORE_RELOAD_MS);

/** Sofort beim Kompass-Rechner nach einer neuen Version fragen (z. B. nachdem er nach „npm run update“ wieder da ist) */
export function checkForUpdate() {
  navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => undefined);
}

/** Gerade offen: ein Fenster (Termin, „Mein Tag“, Suche …) oder ein Eingabefeld mit Cursor */
export function isBusy(doc: Document): boolean {
  if (doc.querySelector('[role="dialog"]')) return true;
  const a = doc.activeElement;
  return !!a && (a.matches('input, textarea, select') || (a as HTMLElement).isContentEditable);
}

/** Netzfehler (Kompass-Rechner kurz nicht erreichbar) sind kein Programmfehler und werden nicht gemeldet */
export const isNetworkError = (e: unknown) =>
  e instanceof TypeError && /load failed|failed to fetch|networkerror|network connection was lost|network request failed/i.test(e.message);
