// Hinweis aufs Weiterscrollen in allen Scrollflächen: weiche Kante (Klassen sh-up/-down/-left/-right, src/styles/scroll-hint.css)
// und ein kleiner Pfeil unten bzw. rechts; Antippen scrollt ein Stück weiter. Ohne Scrollbalken (iPad, iPhone) sieht man sonst nicht, dass es weitergeht.
// Läuft per JS statt Scroll-Animation, damit es auch in Safari 16 (Wand-iPad) wirkt.
import { dayCut, hiddenSides, markSpot, SIDES } from './scrollHint';

/** Alle Flächen, die scrollen können (neue Scrollfläche ⇒ hier eintragen) */
export const SCROLL_AREAS =
  '.pane, .scroll, .board, .contacts, .shelf-body, .news-body, .dn-col, .year-grid, .plan, .tabs, .results, .tg-body, .shelf-tabs, .ct-cats, .home.compact';
/** Anteil der sichtbaren Höhe bzw. Breite, um den ein Tipp auf den Pfeil weiterscrollt (Rest bleibt als Anschluss stehen) */
export const STEP = 0.8;
const ARROW = { down: 'm6 9 6 6 6-6', right: 'm9 6 6 6-6 6' };

/** Seiten mit weicher Kante; Tageslisten oben nur, wenn dort ein Tag angeschnitten ist */
function sidesOf(el: HTMLElement) {
  const hidden = hiddenSides(el);
  if (hidden.has('up') && el.matches('.agenda')) {
    const days = [...el.querySelectorAll('.ag-day')].map((d) => d.getBoundingClientRect());
    if (!dayCut(el.getBoundingClientRect().top, days)) hidden.delete('up');
  }
  return hidden;
}

export function startScrollHints() {
  const layer = document.createElement('div');
  layer.className = 'sh-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  const sizes = new ResizeObserver(() => schedule());
  // beobachtete Flächen; verschwundene wieder abmelden (sonst hält der ResizeObserver alte Ansichten am Wand-iPad tagelang fest)
  const seen = new Set<Element>();
  let frame = 0;
  const schedule = () => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
  };

  // je Fläche ein Pfeil, der bleibt und nur wandert – nicht jedes Mal neu bauen (ruhiger, weniger Arbeit am Wand-iPad)
  const marks = new Map<Element, HTMLButtonElement>();
  function update() {
    for (const el of seen)
      if (!el.isConnected) {
        sizes.unobserve(el);
        seen.delete(el);
      }
    const shown = new Set<HTMLButtonElement>();
    // eigene Pfeile beim Nachsehen ausblenden, sonst träfe elementFromPoint den Pfeil statt der Fläche (kein Zeichnen dazwischen)
    layer.style.visibility = 'hidden';
    for (const el of document.querySelectorAll<HTMLElement>(SCROLL_AREAS)) {
      if (!seen.has(el)) {
        seen.add(el);
        sizes.observe(el);
        el.classList.add('sh-area');
      }
      const hidden = sidesOf(el);
      for (const side of SIDES) el.classList.toggle(`sh-${side}`, hidden.has(side));
      const spot = markSpot(el.getBoundingClientRect(), hidden);
      // nur, wo die Fläche zu sehen ist (nicht unter einem Fenster oder dem Ruhemodus)
      const at = spot && document.elementFromPoint(spot.x, spot.y);
      if (!spot || !at || !el.contains(at)) continue;
      const mark = marks.get(el) ?? layer.appendChild(arrowButton(el));
      marks.set(el, mark);
      mark.style.left = `${spot.x}px`;
      mark.style.top = `${spot.y}px`;
      if (mark.dataset.dir !== spot.dir) {
        mark.dataset.dir = spot.dir;
        mark.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18"><path d="${ARROW[spot.dir]}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      }
      shown.add(mark);
    }
    for (const [el, mark] of marks) {
      if (shown.has(mark)) continue;
      mark.remove();
      marks.delete(el);
    }
    layer.style.visibility = '';
  }

  // Beim Scrollen reicht meist ein Blick auf die eine Fläche: ändern sich ihre Kanten nicht und trägt keine Fläche darin einen
  // Pfeil (der wandern müsste), bleibt alles stehen. Das volle Nachsehen kostet sonst in jedem Bild eine Stilberechnung.
  const onScroll = (e: Event) => {
    const el = e.target;
    if (!frame && el instanceof HTMLElement && seen.has(el)) {
      const hidden = sidesOf(el);
      const same = SIDES.every((s) => el.classList.contains(`sh-${s}`) === hidden.has(s));
      if (same && ![...seen].some((a) => a !== el && el.contains(a))) return;
    }
    schedule();
  };
  addEventListener('scroll', onScroll, { capture: true, passive: true });
  addEventListener('resize', schedule);
  // Inhalt kommt und geht ohne Scrollen (Aufgabe dazu, Ansicht gewechselt); eigene Pfeile zählen nicht
  const content = new MutationObserver((list) => {
    if (list.some((m) => !layer.contains(m.target))) schedule();
  });
  content.observe(document.body, { childList: true, subtree: true });
  schedule();
  /** Aufräumen (Tests) */
  return () => {
    removeEventListener('scroll', onScroll, { capture: true });
    removeEventListener('resize', schedule);
    content.disconnect();
    sizes.disconnect();
    seen.clear();
    cancelAnimationFrame(frame);
    layer.remove();
  };
}

/** Pfeil als Knopf: Antippen scrollt die Fläche um gut eine Bildschirmhöhe bzw. -breite weiter.
 *  Für Vorlesen und Tastatur unsichtbar (aria-hidden, nicht per Tab erreichbar) – dort scrollt man ohnehin selbst. */
function arrowButton(area: HTMLElement) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sh-mark';
  b.tabIndex = -1;
  b.addEventListener('click', () => {
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (b.dataset.dir === 'right') area.scrollBy({ left: area.clientWidth * STEP, behavior });
    else area.scrollBy({ top: area.clientHeight * STEP, behavior });
  });
  return b;
}
