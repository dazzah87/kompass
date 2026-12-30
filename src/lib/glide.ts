// Gleiten statt springen: Zeilen einer Liste rücken an ihren neuen Platz, die Markierung eines Umschalters wandert zum
// gewählten Knopf. Nur Web Animations API (Safari ab 14 auch für ::before); ohne sie oder bei „Bewegung reduzieren“ steht
// alles sofort am Ziel. Dauer und Kurve kommen aus --dur und --ease.
import { reducedMotion } from './starFlight';

export interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Verschiebung (und Größe) am Anfang, damit es aussieht, als käme das Element von `from`; null = nichts zu bewegen */
export function startTransform(from: Place, to: Place): string | null {
  const [dx, dy] = [from.x - to.x, from.y - to.y];
  const [sx, sy] = [to.w ? from.w / to.w : 1, to.h ? from.h / to.h : 1];
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return null;
  return `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
}

/** „0.2s“ oder „200ms“ → 200 */
export const toMs = (v: string) => (parseFloat(v) || 0) * (v.trim().endsWith('ms') ? 1 : 1000);

/** Platz im Layout ohne Scrollen und ohne Drücken */
const layout = (el: HTMLElement): Place => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });

/** Sichtbarer Platz: gleitet es (oder sein ::before) gerade, dann dort – so setzt eine neue Bewegung ohne Sprung an */
export function placeOf(el: HTMLElement, pseudo?: string): Place {
  const p = layout(el);
  const t = getComputedStyle(el, pseudo).transform;
  if (!t || t === 'none') return p;
  const m = new DOMMatrix(t);
  return { x: p.x + m.m41, y: p.y + m.m42, w: p.w * m.m11, h: p.h * m.m22 };
}

const canMove = (el: Element) => typeof el.animate === 'function' && !reducedMotion();
export function timing(dur = '--dur'): KeyframeAnimationOptions {
  const css = getComputedStyle(document.documentElement);
  return { duration: toMs(css.getPropertyValue(dur)), easing: css.getPropertyValue('--ease').trim() || 'ease-out' };
}

/** Zeile gleitet von `from` an ihren jetzigen Platz (Größe bleibt, Text wird nie verzerrt) */
export function glideRow(el: HTMLElement, from: Place) {
  const to = layout(el);
  const start = startTransform({ ...from, w: to.w, h: to.h }, to);
  if (start && canMove(el)) el.animate([{ transform: start }, { transform: 'none' }], timing());
}

/** Neue Zeile blendet ein und kommt ein kleines Stück von oben */
export function enterRow(el: HTMLElement) {
  if (canMove(el))
    el.animate(
      [
        { opacity: 0, transform: 'translateY(-8px)' },
        { opacity: 1, transform: 'none' },
      ],
      timing(),
    );
}

/** Markierung wandert vom vorher gewählten Knopf zum neuen. Während der Fahrt trägt sie ::before (src/styles/motion.css), der Knopf selbst ist so lange durchsichtig. */
export function slideMark(prev: HTMLElement, on: HTMLElement) {
  const start = startTransform(placeOf(prev, '::before'), layout(on));
  if (!start || !canMove(on)) return;
  const time = timing();
  on.animate(
    [
      { transform: start, opacity: 1 },
      { transform: 'none', opacity: 1 },
    ],
    { ...time, pseudoElement: '::before' },
  );
  const clear = { backgroundColor: 'transparent', boxShadow: 'none' };
  on.animate([clear, clear], time);
}

/** Kasten klappt weich auf und zu (Reveal.tsx). Mitten in der Bewegung umgekehrt, geht es von der jetzigen Höhe aus weiter.
 *  `done` erst am Ende – ohne Bewegung sofort. */
export function foldBox(el: HTMLElement, open: boolean, done?: () => void) {
  const now = el.offsetHeight;
  const running = el.getAnimations?.() ?? [];
  running.forEach((a) => a.cancel());
  if (!canMove(el)) return done?.();
  const [shut, full] = [
    { height: '0px', opacity: 0 },
    { height: `${el.scrollHeight}px`, opacity: 1 },
  ];
  const from = running.length ? { height: `${now}px` } : open ? shut : full;
  el.style.overflow = 'hidden'; // nur unterwegs: sonst wären Fokusringe am Rand abgeschnitten
  el.animate([from, open ? full : shut], timing()).onfinish = () => {
    el.style.overflow = '';
    done?.();
  };
}
