// Kontraste der Farb-Tokens je Thema (WCAG 2.1: Text 4,5:1). Rechnet direkt aus theme.css.
import { describe, expect, it } from 'vitest';
/** CSS in einer Zeile (formatiert stehen Regeln über mehrere Zeilen) */
const flat = (s: string) => s.replace(/\s+/g, ' ');
import { PASTELS } from '../../shared/palette';
import { SHEETS, sheet } from './sheet.ts';

const css = flat(sheet('theme.css'));
const block = (sel: string) => css.slice(css.indexOf(sel)).split('}')[0] ?? '';
const tokens = (theme: string) => {
  const out: Record<string, string> = {};
  for (const src of [block(':root {'), block(`[data-theme='${theme}']`)]) {
    for (const m of src.matchAll(/(--[\w-]+):\s*#([0-9a-f]{6}|[0-9a-f]{3})\b/gi))
      out[m[1]!] = `#${m[2]!.length === 3 ? [...m[2]!].map((c) => c + c).join('') : m[2]}`;
  }
  // Verweise auf feste Werte (z. B. --on-primary: var(--on-brass)) auflösen
  for (const src of [block(':root {'), block(`[data-theme='${theme}']`)]) {
    for (const m of src.matchAll(/(--[\w-]+):\s*var\((--[\w-]+)\)/g)) if (out[m[2]!]) out[m[1]!] = out[m[2]!]!;
  }
  return out;
};
const lum = (hex: string) => {
  const lin = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5);
};
const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

describe.each(['light', 'dark'])('Thema %s', (theme) => {
  const t = tokens(theme);
  const pairs: [string, string][] = [
    ['--muted', '--app'],
    ['--muted', '--soft'],
    ['--muted', '--soft-2'],
    ['--accent', '--app'],
    ['--on-accent', '--accent'],
    ['--on-primary', '--primary'],
    ['--ok', '--app'],
    ['--on-ok', '--ok'],
    ['--on-danger', '--danger'],
    ['--danger', '--app'],
    ['--info', '--soft'],
    ['--info', '--app'],
  ];
  it.each(pairs)('%s auf %s ≥ 4,5:1', (fg, bg) => {
    expect(t[fg], `${fg} fehlt`).toBeDefined();
    expect(t[bg], `${bg} fehlt`).toBeDefined();
    expect(ratio(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(['light', 'dark'])('Abend-Schleier, Thema %s', (theme) => {
  const t = tokens(theme);
  const alpha = Number(
    /--evening-a:\s*([\d.]+)/.exec(block(`[data-theme='${theme}']`))?.[1] ?? /--evening-a:\s*([\d.]+)/.exec(block(':root {'))?.[1],
  );
  const muted = /--muted:\s*(#[0-9a-f]{6})/.exec(block(`[data-theme='${theme}']:where([data-evening])`))?.[1] ?? t['--muted']!;
  const dim = (hex: string) =>
    `#${[1, 3, 5]
      .map((i, k) =>
        Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - alpha) + [70, 32, 0][k]! * alpha)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
  it.runIf(theme === 'light')('Stärke gesetzt', () => expect(alpha).toBeGreaterThan(0));
  it.runIf(theme === 'dark')('im Dunkeln kein Schleier (das Design ist schon gedämpft)', () => expect(alpha).toBe(0));
  it('Haupttext unter dem Schleier ≥ 4,5:1', () => {
    for (const bg of ['--app', '--soft', '--soft-2']) expect(ratio(dim(t['--text']!), dim(t[bg]!)), bg).toBeGreaterThanOrEqual(4.5);
  });
  it('Grautext (abends) unter dem Schleier ≥ 4,5:1 auf allen Flächen', () => {
    for (const bg of ['--app', '--soft', '--soft-2']) expect(ratio(dim(muted), dim(t[bg]!)), bg).toBeGreaterThanOrEqual(4.5);
  });
  it('Beschriftung der Leiste unter dem Schleier ≥ 4,5:1', () => {
    expect(ratio(dim(t['--side-text']!), dim(t['--side']!))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(dim(t['--side-ink']!), dim(t['--side']!))).toBeGreaterThanOrEqual(4.5);
  });
});

it('Rot nur für Heute/Jetzt: der Pfeil in der Leiste am iPhone ist Messing', () => {
  const layout = sheet('layout.css');
  const needles = [...layout.matchAll(/\.nav-btn\.active::after[^}]*\}/g)].map((m) => m[0]);
  expect(needles.length).toBeGreaterThan(0);
  for (const n of needles) expect(n).toContain('var(--brass)');
});

// Uhrzeit im Termin (Woche, Monat): Schrift `--evtext` zu `--evmeta` deckend auf der Personenfarbe (mit `--evmix` aufs Papier gemischt)
describe.each(['light', 'dark'])('Uhrzeit im Termin, Thema %s', (theme) => {
  const t = tokens(theme);
  const pct = (name: string) => {
    const m = [block(':root {'), block(`[data-theme='${theme}']`)]
      .map((s) => new RegExp(`${name}:\\s*(\\d+)%`).exec(s)?.[1])
      .filter(Boolean)
      .pop();
    return Number(m) / 100;
  };
  const mix = (a: string, b: string, w: number) =>
    `#${[1, 3, 5]
      .map((i) =>
        Math.round(parseInt(a.slice(i, i + 2), 16) * w + parseInt(b.slice(i, i + 2), 16) * (1 - w))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
  it.each(PASTELS.map((p) => [p.name, p.hex]))('auf %s ≥ 4,5:1', (_name, hex) => {
    const bg = mix(hex, t['--evbase']!, pct('--evmix'));
    expect(ratio(mix(t['--evtext']!, bg, pct('--evmeta')), bg)).toBeGreaterThanOrEqual(4.5);
  });
});

// Woche: Termine getönt (`--evtint`), der laufende voll in Personenfarbe mit Schrift `--evrun`
describe.each(['light', 'dark'])('Getönte Termine, Thema %s', (theme) => {
  const t = tokens(theme);
  const tint = Number(/--evtint:\s*(\d+)%/.exec(block(`[data-theme='${theme}']`))?.[1]) / 100;
  const mix = (a: string, b: string, w: number) =>
    `#${[1, 3, 5]
      .map((i) =>
        Math.round(parseInt(a.slice(i, i + 2), 16) * w + parseInt(b.slice(i, i + 2), 16) * (1 - w))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
  it('Tönung gesetzt', () => expect(tint).toBeGreaterThan(0));
  it('Mischgrund gesetzt; im Dunkeln neutral statt Petrol', () => {
    expect(t['--evbase']).toMatch(/^#[0-9a-f]{6}$/);
    if (theme === 'dark') {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(t['--evbase']!.slice(i, i + 2), 16));
      expect(Math.max(r!, g!, b!) - Math.min(r!, g!, b!)).toBeLessThanOrEqual(8);
    }
  });
  it.each(PASTELS.map((p) => [p.name, p.hex]))('Schrift auf getöntem %s ≥ 4,5:1', (_name, hex) => {
    const bg = mix(hex, t['--evbase']!, tint);
    expect(ratio(t['--evtext']!, bg)).toBeGreaterThanOrEqual(4.5);
  });
  // Titel: im Dunkeln in der Personenfarbe (getönte Fläche bliebe bei Gelb/Orange oliv/braun), hell/Holz wie der Text
  const titleMix = Number(/--evtitle:\s*(\d+)%/.exec(block(`[data-theme='${theme}']`))?.[1] ?? 0) / 100;
  it('Titel in Personenfarbe nur im Dunkeln, dort leise Tönung', () => {
    expect(titleMix).toBe(theme === 'dark' ? 1 : 0);
    if (theme === 'dark') expect(tint).toBeLessThanOrEqual(0.15);
  });
  it.each(PASTELS.map((p) => [p.name, p.hex]))('Titel auf getöntem %s ≥ 4,5:1', (_name, hex) => {
    expect(ratio(mix(hex, t['--evtext']!, titleMix), mix(hex, t['--evbase']!, tint))).toBeGreaterThanOrEqual(4.5);
  });
  const runMix = Number(/--evrunmix:\s*(\d+)%/.exec(block(`[data-theme='${theme}']`))?.[1]) / 100;
  it('laufender Termin: Anteil der Personenfarbe gesetzt, im Dunkeln gedämpft', () => {
    expect(runMix).toBeGreaterThan(0.5);
    if (theme === 'dark') expect(runMix).toBeLessThan(1);
  });
  const famMix = Number(/--evrunfam:\s*(\d+)%/.exec(block(`[data-theme='${theme}']`))?.[1] ?? runMix * 100) / 100;
  it('laufender Termin „für alle“: im Dunkeln weniger Hellgrau, Schrift ≥ 4,5:1', () => {
    if (theme === 'dark') expect(famMix).toBeLessThanOrEqual(0.6);
    expect(ratio(t['--evrun']!, mix(t['--family']!, t['--evbase']!, famMix))).toBeGreaterThanOrEqual(4.5);
  });
  it.each(PASTELS.map((p) => [p.name, p.hex]))('laufender Termin auf %s ≥ 4,5:1', (_name, hex) => {
    expect(t['--evrun'], '--evrun fehlt').toBeDefined();
    const bg = mix(hex, t['--evbase']!, runMix);
    expect(ratio(t['--evrun']!, bg)).toBeGreaterThanOrEqual(4.5);
    // auch die gedimmte Endzeit in der iPhone-Liste (`.ag-time small`, Deckkraft 0,85)
    expect(ratio(mix(t['--evrun']!, bg, 0.85), bg)).toBeGreaterThanOrEqual(4.5);
  });
});

it('Wand-iPad: nichts lässt sich herunterziehen – Seite und alle Scrollflächen ohne Gummiband', () => {
  // body allein reicht nicht: Safari nimmt das Verhalten der Seite von html, Scrollflächen brauchen es selbst.
  // Nicht auf „*“: sonst hält jedes Kind mit overflow: hidden das Mausrad fest (e2e/maus.spec.ts).
  const rule = css.slice(0, css.indexOf('{ overscroll-behavior: none; }'));
  const list = new Set(
    rule
      .slice(rule.lastIndexOf('*/') + 2)
      .split(',')
      .map((x) => x.trim()),
  );
  expect(list).toContain('html');
  expect(block('* { box-sizing')).not.toContain('overscroll');
  const scrollers = SHEETS.map((f) => sheet(f).replace(/\/\*[\s\S]*?\*\//g, ''))
    .flatMap((text) => [...text.matchAll(/([^{}]+)\{[^{}]*overflow(?:-y)?:\s*(?:auto|scroll)/g)])
    .flatMap((m) => m[1]!.split(',').map((x) => x.trim()));
  expect(scrollers.length).toBeGreaterThan(10);
  expect(scrollers.filter((x) => !list.has(x))).toEqual([]);
});

it('Logo bleibt in jedem Thema gleich: Nadelfarben nur in :root', () => {
  for (const theme of ['light', 'dark']) expect(block(`[data-theme='${theme}']`)).not.toMatch(/--needle/);
});

// Leiste und Kartenblatt: deutlich getrennt, Leistenschrift lesbar
describe.each(['light', 'dark'])('Leiste, Thema %s', (theme) => {
  const t = tokens(theme);
  it('hebt sich vom Kartenblatt ab', () => expect(ratio(t['--side']!, t['--app']!)).toBeGreaterThanOrEqual(1.4));
  it('Leistenschrift ≥ 4,5:1', () => {
    expect(ratio(t['--side-text']!, t['--side']!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['--side-active']!, t['--side']!)).toBeGreaterThanOrEqual(4.5);
  });
  it('Namen der Bereiche gut lesbar (≥ 7:1), auf der Leiste wie auf der Lasche', () => {
    expect(ratio(t['--side-ink']!, t['--side']!)).toBeGreaterThanOrEqual(7);
    const ink = /--tab-ink:\s*var\((--[a-z]+)\)/.exec(block(`[data-theme='${theme}']`))![1]!;
    expect(ratio(t[ink]!, t['--app']!)).toBeGreaterThanOrEqual(7);
    // nie die Schmuckfarbe: Symbol und Name tragen in beiden Themen die Schriftfarbe des Blattes (Nutzer, 29.12.2026)
    expect(t[ink]).not.toBe(t['--brass']);
  });
});

// Gedimmte und farbige Schrift auf Personenfarben: rechnet mit den Werten aus den CSS-Dateien, für jede Personenfarbe
const file = (name: string) => sheet(name);
const rule = (src: string, sel: string) => {
  const i = src.indexOf(`\n${sel} {`);
  return i < 0 ? '' : src.slice(i).split('}')[0]!;
};
const mixHex = (a: string, b: string, w: number) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * w + parseInt(b.slice(i, i + 2), 16) * (1 - w))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
const pctOf = (theme: string, name: string) => Number(new RegExp(`${name}:\\s*(\\d+)%`).exec(block(`[data-theme='${theme}']`))?.[1]) / 100;
const opacityOf = (src: string, sel: string) => Number(/opacity:\s*([\d.]+)/.exec(rule(src, sel))?.[1] ?? 1);

describe.each(['light', 'dark'])('Schrift auf Personenfarben, Thema %s', (theme) => {
  const t = tokens(theme);
  // [Datei, Regel, Hintergrund: Mischanteil der Personenfarbe]
  const dimmed: [string, string, string][] = [
    ['calendar.css', '.ag-time small', '--evtint'],
    ['calendar.css', '.badges .badge.more', '--evtint'],
    ['calendar.css', '.dn-meta', '--evmix'],
    ['calendar.css', '.dn-ends', '--evmix'],
    ['calendar.css', '.dn-who', '--evmix'],
    ['calendar.css', '.dn-place', '--evmix'],
    ['school.css', '.tt-cell small', '--evtint'],
    ['school.css', '.tt-line .tt-n', '--evtint'],
  ];
  it.each(dimmed)('%s %s ≥ 4,5:1', (name, sel, mixVar) => {
    expect(rule(file(name), sel), `${sel} fehlt`).not.toBe('');
    const op = opacityOf(file(name), sel);
    for (const p of PASTELS) {
      const bg = mixHex(p.hex, t['--evbase']!, pctOf(theme, mixVar));
      expect(ratio(mixHex(t['--evtext']!, bg, op), bg), p.name).toBeGreaterThanOrEqual(4.5);
    }
  });
  it.each(['.tt-cell small', '.tt-line .tt-n'])('laufende Stunde im Stundenplan: %s ≥ 4,5:1', (sel) => {
    const op = opacityOf(file('school.css'), sel);
    for (const p of PASTELS) {
      const bg = mixHex(p.hex, t['--evbase']!, pctOf(theme, '--evrunmix'));
      expect(ratio(mixHex(t['--evrun']!, bg, op), bg), p.name).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('Restzeit im laufenden Termin (große Schrift) ≥ 3:1', () => {
    const token = /color:\s*var\((--[\w-]+)\)/.exec(rule(file('calendar.css'), '.dn-left'))?.[1];
    for (const p of PASTELS)
      expect(ratio(t[token!]!, mixHex(p.hex, t['--evbase']!, pctOf(theme, '--evmix'))), p.name).toBeGreaterThanOrEqual(3);
  });
  // Kürzel im Kreis: Avatar und Kindergesicht mischen die Personenfarbe mit dem Blatt
  it.each([
    ['components.css', '.avatar'],
    ['kidday.css', '.kid-face'],
  ])('Kürzel in %s %s ≥ 4,5:1', (name, sel) => {
    const w = Number(/(\d+)%,\s*var\(--app\)\)/.exec(rule(file(name), sel))?.[1]) / 100;
    expect(w).toBeGreaterThan(0);
    for (const p of PASTELS) expect(ratio(t['--on-person']!, mixHex(p.hex, t['--app']!, w)), p.name).toBeGreaterThanOrEqual(4.5);
  });
});

// Haken auf dem Ring in Personenfarbe (--cr): Weiß käme bei Gelb/Grün nur auf 2,1–3,2:1, dunkel (--on-person) auf ≥ 3,9:1
it.each([
  ['components.css', '.check'],
  ['kidday.css', '.kid-tick'],
])('Haken in %s %s dunkel statt weiß', (name, sel) => {
  const r = rule(file(name), sel);
  expect(r).toMatch(/background:\s*var\(--cr\)|border:[^;]*var\(--cr\)/);
  expect(/(?:^|[;{\s])color:\s*([^;]+);/.exec(r)?.[1]?.trim()).toBe('var(--on-person)');
});

it('Anbieter-Kürzel: weiße Schrift auf der Anbieterfarbe ≥ 4,5:1', () => {
  const src = file('settings.css');
  const colors = [...src.matchAll(/\.prov\.(google|outlook|icloud|ics)\s*\{\s*background:\s*([^;]+);/g)].flatMap((m) =>
    [...m[2]!.matchAll(/#[0-9a-f]{6}/gi)].map((c) => c[0]),
  );
  expect(colors.length).toBeGreaterThanOrEqual(5);
  for (const c of colors) expect(ratio('#ffffff', c), c).toBeGreaterThanOrEqual(4.5);
});

// Audit F1: Fokusring in der Leiste. --primary ist im hellen Design die Farbe der Leiste (1:1), daher dort Messing ≥ 3:1 (WCAG 2.4.7/1.4.11)
it('Holz-Design ist entfernt (keine Farbwerte, keine Regeln)', () => {
  const all = ['theme.css', 'layout.css', 'components.css', 'settings.css'].map((f) => sheet(f)).join('\n');
  expect(all).not.toMatch(/data-theme='wood'/);
});

describe('Fokusring in der Leiste', () => {
  const brass = tokens('light')['--brass']!;
  it.each([
    ['hell', tokens('light')['--side']!],
    ['dunkel', tokens('dark')['--side']!],
  ])('Messing auf der Leiste (%s) ≥ 3:1', (_n, side) => {
    expect(ratio(brass, side)).toBeGreaterThanOrEqual(3);
  });
  it('Gegenprobe: --primary auf der Leiste im hellen Design ist unsichtbar', () => {
    expect(ratio(tokens('light')['--primary']!, tokens('light')['--side']!)).toBeLessThan(1.1);
  });
  it('touch.css setzt Messing für die Leiste', () => {
    const touch = flat(sheet('touch.css'));
    expect(touch).toContain('.side :focus-visible { outline-color: var(--brass); }');
  });
});

describe('Himmel der Startkarte (start/clock.css)', () => {
  const css = sheet('start/clock.css');
  it('Wetter-Widget: Schrift auf dem Himmelston in beiden Designs lesbar (≥ 4,5:1)', () => {
    const air = [...css.matchAll(/--air: (#[0-9a-f]{6})/g)].map((m) => m[1]!);
    expect(air).toHaveLength(2);
    expect(ratio(tokens('light')['--text']!, air[0]!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(tokens('dark')['--text']!, air[1]!)).toBeGreaterThanOrEqual(4.5);
  });
  const colors = [...css.matchAll(/linear-gradient\(([^)]*)\)/g)].flatMap((m) => m[1]!.match(/#[0-9a-f]{6}/g) ?? []);
  it('weiße Schrift ist auf jeder Farbe des Himmels lesbar (≥ 4,5:1)', () => {
    expect(colors.length).toBe(9);
    expect(colors.filter((c) => ratio('#ffffff', c) < 4.5)).toEqual([]);
  });
});

describe('Schild „Getrennt“ (layout/header-people.css)', () => {
  const mix = (a: string, b: string, share: number) =>
    `#${[1, 3, 5]
      .map((i) =>
        Math.round(parseInt(a.slice(i, i + 2), 16) * share + parseInt(b.slice(i, i + 2), 16) * (1 - share))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
  it.each(['light', 'dark'] as const)('%s: Schrift ≥ 4,5:1 auf der getönten Fläche', (t) => {
    const css = sheet('layout/header-people.css');
    expect(css).toContain('background: color-mix(in srgb, var(--danger) 10%, var(--app))');
    expect(css).toContain('color: color-mix(in srgb, var(--danger) 86%, var(--text))');
    const c = tokens(t);
    const [danger, app, text] = [c['--danger']!, c['--app']!, c['--text']!];
    expect(ratio(mix(danger, text, 0.86), mix(danger, app, 0.1))).toBeGreaterThanOrEqual(4.5);
  });
});

// Audit F3: ausgeschalteter Schalter mit Rand in --muted (≥ 4,5:1 auf --soft-2, oben geprüft); ohne Rand nur 1,18:1
it('Schalter im Aus-Zustand hat einen sichtbaren Rand', () => {
  const forms = flat(sheet('forms.css'));
  expect(forms).toContain('.switch:not(.on) { box-shadow: inset 0 0 0 2px var(--muted); }');
  for (const t of ['light', 'dark']) expect(ratio(tokens(t)['--soft-2']!, tokens(t)['--app']!)).toBeLessThan(3); // Gegenprobe
});

// Formstil „Fläche & Kreis“: helle Karten auf getönter Fläche, abgesetzt durch feine Linie und einen Hauch Schatten
it('Aufgaben-Karten: Linie und Schatten, kein kräftiger Rahmen', () => {
  expect(flat(sheet('components.css'))).toMatch(/\.item \{[^}]*box-shadow: inset 0 0 0 1px var\(--line-2\), var\(--shadow-sm\)/);
});
it.each(['light', 'dark'])('Fläche und Karte unterscheiden sich, Grautext bleibt auf der Fläche lesbar (Thema %s)', (theme) => {
  const t = tokens(theme);
  expect(t['--soft']).not.toBe(t['--app']);
  expect(ratio(t['--muted']!, t['--soft']!)).toBeGreaterThanOrEqual(4.5);
});
