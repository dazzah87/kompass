// iPadOS schiebt die Seite beim Tippen in ein Feld weit unten nach oben und lässt sie als Home-Bildschirm-App danach
// manchmal so stehen: unten bleibt ein Streifen, Tipps landen daneben (WebKit-Fehler 254861, noch offen).
// Kompass scrollt nur in seinen Flächen, nie die Seite selbst ⇒ ohne aktives Feld gehört sie immer an den Anfang.

const FIELD = 'input, textarea, select';
/** Kurz warten: beim Wechsel ins nächste Feld ist einen Moment lang keines aktiv, und iPadOS meldet die neue Höhe verspätet */
const SETTLE_MS = 100;

export function keepPageInPlace(win: Window = window, doc: Document = document): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reset = () => {
    if (doc.activeElement?.matches(FIELD)) return;
    if ((win.visualViewport?.scale ?? 1) !== 1) return; // von Hand vergrößert: Ausschnitt nicht verschieben
    win.scrollTo(0, 0);
  };
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(reset, SETTLE_MS);
  };
  doc.addEventListener('focusout', soon);
  win.visualViewport?.addEventListener('resize', soon); // Tastatur auf oder zu
}
