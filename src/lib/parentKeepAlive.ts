// Eltern-Modus am Wand-iPad gleitend halten, solange Eltern arbeiten – auch bevor sie etwas speichern
// (sonst endet er mitten im Ausfüllen eines Formulars). Speichern verlängert ihn ohnehin (Server, `X-Parent-Left`).

/** Höchstens so oft beim Server verlängern (2 Min. Laufzeit ⇒ reichlich Puffer) */
export const KEEPALIVE_EVERY_MS = 15_000;

type El = { closest: (sel: string) => unknown } | null;
/** Textfelder (auch in der Einstellungen-Seite) */
const FIELD = 'input, textarea, select, [contenteditable="true"]';
/** Formular-Fenster (`Modal` aus ui.tsx mit Eingabefeldern). Nicht Belohnungen, Termin ansehen, PIN, „Mein Tag“
 *  oder die Tafel (alles ohne Felder) – Kinder halten ihn so nicht offen, wenn die Eltern weggegangen sind. */
const WINDOW = 'dialog.modal-bg:has(input, textarea, select)';

/** Zählt dieses Ereignis als Eltern-Arbeit? Tastatur: in einem Feld; Tippen/Klicken: in einem Fenster oder Feld */
export function isParentWork(kind: 'key' | 'pointer', el: El): boolean {
  if (!el) return false;
  if (el.closest(FIELD)) return true;
  return kind === 'pointer' && Boolean(el.closest(WINDOW));
}

/** Jetzt beim Server verlängern? Nur, solange entsperrt, und nicht öfter als alle KEEPALIVE_EVERY_MS */
export const keepAliveDue = (now: number, lastSent: number, unlockedUntil: number) =>
  unlockedUntil > now && now - lastSent >= KEEPALIVE_EVERY_MS;
