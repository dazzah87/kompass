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

/** So lange nach einem Tipp auf „Aktualisieren“/„Neu laden“ gilt: die neue Version sofort zeigen, keine Ruhepause abwarten */
export const WANTED_MS = 60_000;
/** Höchstens so lange auf eine gerade ladende neue Version warten, dann trotzdem neu laden */
export const UPDATE_WAIT_MS = 15_000;

/** Jetzt neu laden? Nur ohne offenes Fenster/Eingabefeld – direkt nach dem Öffnen oder nach einem Tipp auf
 *  „Aktualisieren“ sofort, sonst nach einer Ruhepause (das Wand-iPad soll niemandem unter dem Finger neu laden). */
export const reloadNow = (now: number, lastInput: number, busy: boolean, loadedAt = -Infinity, wantedAt = -Infinity) =>
  !busy && (now - loadedAt < JUST_LOADED_MS || now - wantedAt < WANTED_MS || now - lastInput >= IDLE_BEFORE_RELOAD_MS);

let wantedAt = -Infinity;
/** Zeitpunkt des letzten Tipps auf „Aktualisieren“/„Neu laden“ (für reloadNow) */
export const updateWantedAt = () => wantedAt;

type Sw = Pick<ServiceWorkerContainer, 'getRegistration'> | undefined;

/** Beim Kompass-Rechner nach einer neuen Version fragen (z. B. nachdem er nach „npm run update“ wieder da ist).
 *  true = eine neue Version wird gerade geladen und übernimmt gleich (dann lädt die Seite von selbst neu). */
export async function checkForUpdate(sw: Sw = navigator.serviceWorker): Promise<boolean> {
  try {
    const r = await sw?.getRegistration();
    if (!r) return false;
    await r.update();
    return !!(r.installing ?? r.waiting);
  } catch {
    return false; // Kompass-Rechner gerade nicht erreichbar: nächster Versuch beim Wiederverbinden bzw. stündlich
  }
}

/** Tipp auf „Aktualisieren“: nach neuer Version fragen – kommt eine, lädt die Seite sofort neu statt erst in der Ruhepause */
export function requestUpdate(sw: Sw = navigator.serviceWorker, now = Date.now()): Promise<boolean> {
  wantedAt = now;
  return checkForUpdate(sw);
}

/** „Neu laden“: erst die neue Version holen, dann neu laden. Ein bloßes location.reload() zeigte oft noch die alte Hülle
 *  aus dem Zwischenspeicher – dafür musste man mehrmals tippen. */
export async function reloadToNewest(sw: Sw = navigator.serviceWorker, reload = () => location.reload(), waitMs = UPDATE_WAIT_MS) {
  // Neue Version unterwegs: sie lädt die Seite beim Übernehmen selbst neu (onNeedReload); bleibt sie hängen, trotzdem neu laden
  if (await requestUpdate(sw)) setTimeout(reload, waitMs);
  else reload();
}

/** Gerade offen: ein Fenster (Termin, „Mein Tag“, Suche …) oder ein Eingabefeld mit Cursor */
export function isBusy(doc: Document): boolean {
  if (doc.querySelector('dialog[open], [role="dialog"]')) return true;
  const a = doc.activeElement;
  return !!a && (a.matches('input, textarea, select') || (a as HTMLElement).isContentEditable);
}

/** Netzfehler (Kompass-Rechner kurz nicht erreichbar) sind kein Programmfehler und werden nicht gemeldet */
export const isNetworkError = (e: unknown) =>
  e instanceof TypeError && /load failed|failed to fetch|networkerror|network connection was lost|network request failed/i.test(e.message);

/** Nach einem Update fehlen der noch offenen alten Seite ihre nachgeladenen Teile (Einstellungen, „Mein Tag“ …):
 *  dann sofort neu laden – höchstens einmal in diesem Abstand, sonst droht eine Endlosschleife */
export const CHUNK_RELOAD_GAP_MS = 5 * 60_000;
export const reloadAfterChunkError = (now: number, lastReload: number | null) =>
  lastReload === null || now - lastReload >= CHUNK_RELOAD_GAP_MS;
