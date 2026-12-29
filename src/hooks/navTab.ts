// Zeichnet die Lasche der Leiste (Form und Weg: src/lib/navTab.ts). Beim Wechsel des Bereichs fährt sie, sonst (Fenstergröße,
// kompakte Leiste, Bereiche an/aus, „Bewegung reduzieren“) steht sie sofort richtig.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { coverClip, sheetCorners, swing, tabAt, tabPath, TRAIL_MS, type Tab } from '../lib/navTab';
import { reducedMotion } from '../lib/starFlight';

/** Platz des offenen Punktes; ohne offenen Bereich (Einstellungen) schließt sich die Lasche, wo sie zuletzt stand */
function measure(nav: HTMLElement, last: Tab | null): Tab | null {
  const on = nav.querySelector<HTMLElement>('.nav-btn.active:not(.only-compact)'); // „Mehr“ gibt es hier nur versteckt;
  if (!on) return last && { ...last, w: nav.offsetWidth, open: 0 };
  const mid = on.offsetTop + on.offsetHeight / 2;
  return { x: on.offsetLeft, w: nav.offsetWidth, lead: mid, trail: mid, h: on.offsetHeight, open: 1 };
}

function draw(nav: HTMLElement, tab: Tab | null) {
  nav.querySelector('.nav-tab-corners')?.setAttribute('d', sheetCorners(tab, nav.offsetWidth, nav.clientHeight));
  nav.querySelector('.nav-tab-shape')?.setAttribute('d', tab ? tabPath(tab) : '');
}

/** Unterwegs trägt jeder Punkt eine Kopie in der Farbe auf der Lasche; sie ist nur dort zu sehen, wo die Lasche gerade ist */
function cover(nav: HTMLElement, tab: Tab | null) {
  nav.toggleAttribute('data-moving', !!tab);
  for (const el of nav.querySelectorAll<HTMLElement>('.nav-on')) {
    const btn = el.parentElement!;
    el.style.clipPath = tab ? coverClip(tab, { left: btn.offsetLeft, top: btn.offsetTop, height: btn.offsetHeight }) : '';
  }
}

function turnNeedle(nav: HTMLElement, angle: number) {
  for (const el of nav.querySelectorAll<SVGElement>('.compass-needle')) el.style.transform = angle ? `rotate(${angle.toFixed(1)}deg)` : '';
}

interface State {
  tab: Tab | null;
  raf: number;
  layout: string;
}
const stop = (s: State) => cancelAnimationFrame(s.raf);
/** Fahrt beenden: Die Lasche steht am offenen Punkt */
function settle(nav: HTMLElement, s: State) {
  stop(s);
  s.tab = measure(nav, s.tab);
  draw(nav, s.tab);
  cover(nav, null);
  turnNeedle(nav, 0);
}

/** `view`: offener Bereich (Wechsel ⇒ Fahrt) · `layout`: alles, was Punkte verschiebt (⇒ springen) · `on`: am iPhone aus */
export function useNavTab(view: string, layout: string, on: boolean): RefObject<HTMLElement | null> {
  const ref = useRef<HTMLElement>(null);
  const state = useRef<State>({ tab: null, raf: 0, layout: '' });

  useLayoutEffect(() => {
    const nav = ref.current;
    const s = state.current;
    if (!nav) return;
    if (!on) {
      stop(s);
      s.tab = null;
      return cover(nav, null);
    }
    const from = s.tab;
    const to = measure(nav, from);
    const jump = !from || !to || s.layout !== layout || reducedMotion();
    s.layout = layout;
    if (jump) return settle(nav, s);

    stop(s);
    // aus den Einstellungen zurück: Die Lasche öffnet sich am neuen Platz, statt dorthin zu fahren
    const start = from.open > 0 ? from : { ...to, open: 0 };
    let [t0, last, angle] = [0, 0, 0];
    const frame = (t: number) => {
      t0 ||= t;
      const tab = tabAt(start, to, t - t0);
      angle = swing(angle, last ? tab.lead - s.tab!.lead : 0, last ? t - last : 0);
      last = t;
      s.tab = tab;
      if (t - t0 >= TRAIL_MS && Math.abs(angle) < 0.5) return settle(nav, s);
      draw(nav, tab);
      cover(nav, tab);
      turnNeedle(nav, angle);
      s.raf = requestAnimationFrame(frame);
    };
    s.tab = start;
    draw(nav, start);
    cover(nav, start);
    s.raf = requestAnimationFrame(frame);
  }, [view, layout, on]);

  useEffect(() => {
    const nav = ref.current;
    const s = state.current;
    if (!nav || !on || typeof ResizeObserver === 'undefined') return () => stop(s);
    const watch = new ResizeObserver(() => settle(nav, s));
    // auch die Punkte: „Neu“ oder „Mein Tag“ kommt und geht (Eltern-PIN), dann rücken sie bei gleicher Leistenhöhe
    for (const el of [nav, ...nav.querySelectorAll('.nav-btn')]) watch.observe(el);
    return () => {
      watch.disconnect();
      stop(s);
    };
  }, [layout, on]);

  return ref;
}
