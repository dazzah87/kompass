// Fokus nach dem Schließen eines Fensters zurückgeben – ohne Ring, wenn das Fenster per Finger geöffnet wurde.
// Safari fokussiert Knöpfe beim Antippen nicht: Nach Tippen im Fenster (Bildschirmtastatur) und „Speichern“ hält es
// die Rückgabe für Tastaturbedienung und zeigt den :focus-visible-Ring um den Eintrag. Mit Tastatur bleibt er.

export type Modality = 'key' | 'pointer';
let last: Modality = 'pointer';

/** Letzte Bedienart merken (Erfassungsphase, vor allen anderen Handlern) */
export function trackModality(target: EventTarget): void {
  target.addEventListener('keydown', () => { last = 'key'; }, true);
  target.addEventListener('pointerdown', () => { last = 'pointer'; }, true);
}

export const lastModality = (): Modality => last;

export const QUIET = 'data-quiet-focus';

type Focusable = EventTarget & Pick<HTMLElement, 'focus' | 'setAttribute' | 'removeAttribute'>;

/** Fokus zurück zum Öffner; per Finger geöffnet ⇒ Ring aus, bis Tastatur benutzt wird oder der Fokus weiterzieht */
export function returnFocus(el: Focusable, openedWith: Modality): void {
  el.focus({ preventScroll: true });
  if (openedWith === 'key') return;
  el.setAttribute(QUIET, '');
  const clear = () => {
    el.removeAttribute(QUIET);
    el.removeEventListener('blur', clear);
    el.removeEventListener('keydown', clear);
  };
  el.addEventListener('blur', clear);
  el.addEventListener('keydown', clear);
}
