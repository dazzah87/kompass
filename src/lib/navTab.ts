// Lasche der Leiste (iPad): Der offene Bereich ist mit dem Kartenblatt verbunden. Hier nur die Form und der Weg, ohne DOM –
// gezeichnet wird in src/hooks/navTab.ts. Alle Rundungen sind Kreisbögen mit demselben Radius.

/** Radius der Lasche, ihrer Kehlen zum Blatt und der Blattecken */
export const TAB_R = 22;
/** Vorder- und Hinterkante laufen verschieden lang: Die Lasche streckt sich beim Wechsel und zieht sich am Ziel zusammen */
export const LEAD_MS = 300;
export const TRAIL_MS = 440;

export interface Tab {
  /** linke Kante und Breite der Leiste */
  x: number;
  w: number;
  /** Mitte der vorderen und der hinteren Kante (in Ruhe gleich), Höhe eines Punktes */
  lead: number;
  trail: number;
  h: number;
  /** 0 = zu (Einstellungen: kein Bereich offen), 1 = offen */
  open: number;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const round = (n: number) => Math.round(n * 100) / 100;

export const tabEdges = (t: Tab) => ({
  left: t.w - (t.w - t.x) * t.open,
  top: Math.min(t.lead, t.trail) - t.h / 2,
  bottom: Math.max(t.lead, t.trail) + t.h / 2,
});

/** Umriss der Lasche als SVG-Pfad; leer, wenn sie zu ist */
export function tabPath(t: Tab): string {
  const { left, top, bottom } = tabEdges(t);
  const r = Math.min(TAB_R, (t.w - left) / 2, (bottom - top) / 2);
  if (r < 0.5) return '';
  const up = clamp(top, 0, r); // ganz oben ist weniger Platz für die Kehle
  const n = { w: t.w, l: left, a: top, b: bottom, r, up };
  const p = Object.fromEntries(Object.entries(n).map(([k, v]) => [k, round(v)])) as typeof n;
  const arc = (rad: number, sweep: 0 | 1, x: number, y: number) => `A${rad} ${rad} 0 0 ${sweep} ${round(x)} ${round(y)}`;
  return [
    `M${p.w} ${round(p.a - p.up)}${arc(p.up, 1, p.w - p.up, p.a)}H${round(p.l + p.r)}`,
    `${arc(p.r, 0, p.l, p.a + p.r)}V${round(p.b - p.r)}${arc(p.r, 0, p.l + p.r, p.b)}`,
    `H${round(p.w - p.r)}${arc(p.r, 1, p.w, p.b + p.r)}Z`,
  ].join('');
}

/** Runde Ecken des Blattes links oben und unten (in Leistenfarbe). Die obere verschwindet, sobald die Lasche sie erreicht. */
export function sheetCorners(t: Tab | null, w: number, height: number): string {
  const free = t ? clamp(tabEdges(t).top - TAB_R, 0, TAB_R) : TAB_R;
  const top = round(t ? TAB_R + (free - TAB_R) * t.open : TAB_R);
  const r = TAB_R;
  return `M${w} 0H${w + top}A${top} ${top} 0 0 0 ${w} ${top}ZM${w} ${height}V${height - r}A${r} ${r} 0 0 0 ${w + r} ${height}Z`;
}

/** Sichtbarer Teil der hellen bzw. dunklen Kopie eines Punktes: genau so weit, wie die Lasche ihn bedeckt */
export function coverClip(t: Tab, item: { left: number; top: number; height: number }): string {
  const { left, top, bottom } = tabEdges(t);
  const cut = [top - item.top, 0, item.top + item.height - bottom, left - item.left].map((n) => `${round(Math.max(0, n))}px`);
  return `inset(${cut.join(' ')})`;
}

const ease = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;
/** Stand nach `ms`. Angefangen wird immer am sichtbaren Stand, so lässt sich eine Fahrt jederzeit umlenken. */
export function tabAt(from: Tab, to: Tab, ms: number): Tab {
  const [a, b] = [ease(ms / LEAD_MS), ease(ms / TRAIL_MS)];
  return {
    ...to,
    lead: from.lead + (to.lead - from.lead) * a,
    trail: from.trail + (to.trail - from.trail) * b,
    open: from.open + (to.open - from.open) * a,
  };
}

/** Ausschlag der Kompassnadel (Grad): folgt der Fahrt der Lasche und pendelt danach aus */
export function swing(angle: number, movedPx: number, ms: number): number {
  if (ms <= 0) return angle;
  const target = clamp((movedPx / ms) * 60, -70, 70);
  return angle + (target - angle) * Math.min(1, ms / 90);
}
