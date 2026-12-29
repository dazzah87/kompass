// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startScrollHints } from './scrollHintWatch';

/** Scrollfläche mit festen Maßen (happy-dom rechnet kein Layout) */
function area(cls: string, dims: { scrollHeight?: number; scrollWidth?: number; clientHeight?: number; clientWidth?: number }) {
  const el = document.createElement('div');
  el.className = cls;
  const d = { scrollHeight: 400, scrollWidth: 300, clientHeight: 400, clientWidth: 300, ...dims };
  for (const [k, v] of Object.entries(d)) Object.defineProperty(el, k, { configurable: true, value: v });
  el.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: d.clientWidth,
    height: d.clientHeight,
    right: d.clientWidth,
    bottom: d.clientHeight,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  document.body.appendChild(el);
  return el;
}
const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
let stop: (() => void) | undefined;

afterEach(() => {
  stop?.();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('startScrollHints', () => {
  it('lange Spalte: unten ausblenden und Pfeil nach unten; ganz unten: oben ausblenden, kein Pfeil', async () => {
    const el = area('scroll', { scrollHeight: 900 });
    document.elementFromPoint = () => el;
    stop = startScrollHints();
    await frame();
    expect(el.classList.contains('sh-down')).toBe(true);
    expect(el.classList.contains('sh-up')).toBe(false);
    const mark = document.querySelector<HTMLElement>('.sh-layer .sh-mark');
    expect(mark?.style.top).toBe('378px');
    expect(document.querySelector('.sh-layer')?.getAttribute('aria-hidden')).toBe('true');
    el.scrollTop = 100; // noch nicht unten: derselbe Pfeil bleibt stehen (nicht neu gebaut)
    el.dispatchEvent(new Event('scroll'));
    await frame();
    expect(document.querySelector('.sh-mark')).toBe(mark);
    expect(el.classList.contains('sh-up')).toBe(true);
    el.scrollTop = 500;
    el.dispatchEvent(new Event('scroll'));
    await frame();
    expect(el.classList.contains('sh-down')).toBe(false);
    expect(el.classList.contains('sh-up')).toBe(true);
    expect(document.querySelectorAll('.sh-mark')).toHaveLength(0);
  });

  it('Reiter zum Wischen: rechts ausblenden, Pfeil rechts', async () => {
    const el = area('tabs', { scrollWidth: 900, clientHeight: 44 });
    document.elementFromPoint = () => el;
    stop = startScrollHints();
    await frame();
    expect(el.classList.contains('sh-right')).toBe(true);
    expect(document.querySelector<HTMLElement>('.sh-mark')?.style.left).toBe('278px');
  });

  it('Fläche unter einem Fenster: Kante ja, aber kein Pfeil', async () => {
    area('pane', { scrollHeight: 900 });
    const modal = document.createElement('div');
    document.body.appendChild(modal);
    document.elementFromPoint = () => modal;
    stop = startScrollHints();
    await frame();
    expect(document.querySelector('.pane')?.classList.contains('sh-down')).toBe(true);
    expect(document.querySelectorAll('.sh-mark')).toHaveLength(0);
  });

  it('passt alles hinein: nichts; neue Fläche später im Inhalt wird erkannt', async () => {
    const el = area('scroll', {});
    document.elementFromPoint = () => el;
    stop = startScrollHints();
    await frame();
    expect([...el.classList].filter((c) => c.startsWith('sh-') && c !== 'sh-area')).toEqual([]);
    const late = area('board', { scrollHeight: 900 });
    document.elementFromPoint = () => late;
    await frame();
    expect(late.classList.contains('sh-down')).toBe(true);
  });

  it('Antippen des Pfeils scrollt weiter: unten um 80 % der Höhe, rechts um 80 % der Breite', async () => {
    const col = area('scroll', { scrollHeight: 900 });
    const tabs = area('tabs', { scrollWidth: 900, clientHeight: 44 });
    col.scrollBy = vi.fn();
    tabs.scrollBy = vi.fn();
    document.elementFromPoint = (x) => (x === 150 ? col : tabs);
    stop = startScrollHints();
    await frame();
    const marks = [...document.querySelectorAll<HTMLButtonElement>('.sh-mark')];
    expect(marks.map((m) => m.dataset.dir)).toEqual(['down', 'right']);
    expect(marks.every((m) => m.tabIndex === -1)).toBe(true);
    marks[0]!.click();
    marks[1]!.click();
    expect(col.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ top: 320 }));
    expect(tabs.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: 240 }));
  });

  it('mitten im Scrollen (Kanten bleiben gleich): kein neues Nachsehen; ändert sich eine Kante, wieder', async () => {
    const el = area('scroll', { scrollHeight: 900 });
    const look = vi.fn(() => el);
    document.elementFromPoint = look;
    stop = startScrollHints();
    await frame();
    const scrollTo = async (top: number) => {
      look.mockClear();
      el.scrollTop = top;
      el.dispatchEvent(new Event('scroll'));
      await frame();
      return look.mock.calls.length;
    };
    expect(await scrollTo(100)).toBe(1); // oben kommt die Kante dazu
    expect(await scrollTo(200)).toBe(0);
    expect(await scrollTo(300)).toBe(0);
    expect(el.classList.contains('sh-up')).toBe(true);
    expect(document.querySelectorAll('.sh-mark')).toHaveLength(1);
    await scrollTo(500); // ganz unten: Pfeil weg
    expect(document.querySelectorAll('.sh-mark')).toHaveLength(0);
  });

  it('Fläche in einer Fläche: scrollt die äußere, wandert der Pfeil der inneren mit', async () => {
    const outer = area('scroll', { scrollHeight: 900 });
    const inner = area('tabs', { scrollWidth: 900, clientHeight: 44 });
    outer.appendChild(inner);
    const look = vi.fn(() => inner);
    document.elementFromPoint = look;
    stop = startScrollHints();
    await frame();
    outer.scrollTop = 100;
    outer.dispatchEvent(new Event('scroll'));
    await frame();
    look.mockClear();
    outer.scrollTop = 120;
    outer.dispatchEvent(new Event('scroll'));
    await frame();
    expect(look).toHaveBeenCalled();
  });

  it('verschwundene Fläche wird beim ResizeObserver wieder abgemeldet', async () => {
    const unobserve = vi.spyOn(ResizeObserver.prototype, 'unobserve');
    const el = area('scroll', { scrollHeight: 900 });
    document.elementFromPoint = () => el;
    stop = startScrollHints();
    await frame();
    expect(unobserve).not.toHaveBeenCalled();
    el.remove();
    await frame();
    expect(unobserve).toHaveBeenCalledWith(el);
  });

  it('Aufräumen entfernt die Pfeil-Ebene', () => {
    stop = startScrollHints();
    stop();
    stop = undefined;
    expect(document.querySelector('.sh-layer')).toBeNull();
  });
});
