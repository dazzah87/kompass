// „Mein Tag“: Der Stern fliegt beim Abhaken von der Karte zur Sternzahl oben – so sieht das Kind, wohin er geht.
// Web Animations API (Safari ab 13.1); ohne sie oder bei „Bewegung reduzieren“ fliegt nichts, die Zahl zählt trotzdem.

type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

/** Start (Mitte der Karte) und Weg bis zur Mitte des Ziels, in Pixeln */
export function flightPath(from: Box, to: Box) {
  const x = from.left + from.width / 2;
  const y = from.top + from.height / 2;
  return { x, y, dx: to.left + to.width / 2 - x, dy: to.top + to.height / 2 - y };
}

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Dauer, bis der Stern oben ankommt – dann steigt die Zahl (src/lib/countUp.ts) */
export const FLIGHT_MS = 700;

export function flyStar(from: Element, to: Element | null) {
  if (!to || reducedMotion()) return;
  const { x, y, dx, dy } = flightPath(from.getBoundingClientRect(), to.getBoundingClientRect());
  const el = document.createElement('span');
  el.className = 'kid-fly';
  el.textContent = '⭐';
  el.setAttribute('aria-hidden', 'true');
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  // im selben <dialog> wie die Karte (oberste Ebene) – sonst läge der Stern unter „Mein Tag“
  (from.closest('dialog') ?? document.body).appendChild(el);
  if (typeof el.animate !== 'function') {
    el.remove();
    return;
  }
  const anim = el.animate(
    [
      { transform: 'translate(0, 0) scale(0.8)' },
      { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 70}px) scale(1.6)`, offset: 0.35 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.7)`, opacity: 0.8 },
    ],
    { duration: FLIGHT_MS + 50, easing: 'ease-in' },
  );
  const done = () => el.remove();
  anim.onfinish = done;
  anim.oncancel = done;
  window.setTimeout(done, 1500); // falls das Ende nie gemeldet wird (Tab im Hintergrund)
}
