// Abstände, Rundungen, Schrift: neue Regeln nutzen die Stufen aus theme.css (docs/GUIDELINES.md).
// Erlaubt bleiben 0/1px (Haarlinie) und große Anzeigen ab 30px (Uhr, Emojis, Zahlen), alles andere über var(--…).
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('./', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.css') && f !== 'theme.css');
const decls = files.flatMap((f) => {
  const css = readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/(?:^|[;{\s])([a-z-]+)\s*:\s*([^;{}]+)/g)].map((m) => ({ f, prop: m[1] ?? '', value: (m[2] ?? '').trim() }));
});
/** Zahlen in px, ohne die Rückfallwerte in var(--x, 12px) */
const px = (v: string) => [...v.replace(/var\([^()]*\)/g, '').matchAll(/(?<![\w.-])-?(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1] ?? 0));

describe('Design-Skala', () => {
  it('Abstände und Rundungen nur über --space-*/--radius-* (außer 0/1px)', () => {
    const off = decls.filter(
      (d) => /^(padding|margin|gap|row-gap|column-gap|border-radius)/.test(d.prop) && px(d.value).some((n) => n > 1),
    );
    expect(off.map((d) => `${d.f}: ${d.prop}: ${d.value}`)).toEqual([]);
  });
  it('nur die Stufen aus theme.css (4-px-Raster, drei Rundungen)', () => {
    const theme = readFileSync(new URL('theme.css', dir), 'utf8');
    const defined = new Set([...theme.matchAll(/(--(?:space|radius)-[a-z0-9]+)\s*:/g)].map((m) => m[1]));
    const used = new Set(
      files
        .concat('theme.css')
        .flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(/var\((--(?:space|radius)-[a-z0-9]+)\)/g)].map((m) => m[1])),
    );
    expect([...used].filter((v) => !defined.has(v))).toEqual([]);
    expect([...defined].sort()).toEqual([
      '--radius-lg',
      '--radius-md',
      '--radius-pill',
      '--radius-sm',
      '--space-2xl',
      '--space-3xl',
      '--space-hair',
      '--space-lg',
      '--space-md',
      '--space-sm',
      '--space-xl',
      '--space-xs',
    ]);
  });
  it('Schrift in sechs Größen (12, 14, 16, 18, 22, 32 px)', () => {
    const theme = readFileSync(new URL('theme.css', dir), 'utf8');
    const defined = [...theme.matchAll(/(--fs-[a-z0-9]+)\s*:\s*(\d+)px/g)].map((m) => `${m[1]}:${m[2]}`);
    expect(defined).toEqual(['--fs-xs:12', '--fs-sm:14', '--fs-md:16', '--fs-lg:18', '--fs-xl:22', '--fs-2xl:32']);
    const names = new Set(defined.map((d) => d.split(':')[0]));
    const used = files
      .concat('theme.css')
      .flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(/var\((--fs-[a-z0-9]+)\)/g)].map((m) => m[1]));
    expect(used.filter((v) => !names.has(v))).toEqual([]);
    // 12 px nie in „Mein Tag“ (Kinder lesen aus der Ferne)
    expect(readFileSync(new URL('kidday.css', dir), 'utf8')).not.toMatch(/var\(--fs-xs\)/);
  });
  it('Personen-Streifen nur über --stripe (4 px) und --stripe-l (6 px)', () => {
    // Ausnahme: das Dreieck der Jetzt-Linie ist ein Rand-Trick, kein Streifen
    const off = decls.filter(
      (d) =>
        (d.prop === 'border-left' &&
          px(d.value).some((n) => n > 1) &&
          !/^10px solid transparent|^10px solid var\(--accent\)/.test(d.value)) ||
        (d.prop === 'box-shadow' && /inset -?\d+px 0 0 /.test(d.value)),
    );
    expect(off.map((d) => `${d.f}: ${d.prop}: ${d.value}`)).toEqual([]);
  });
  it('Bewegung der Bedienung über --dur-*/--ease (Feiern in „Mein Tag“, Ruhemodus, Drehen ausgenommen)', () => {
    const own = new Set(['kidday.css']);
    const off = decls.filter(
      (d) =>
        !own.has(d.f) &&
        /^(transition|animation)(-duration|-timing-function)?$/.test(d.prop) &&
        !/quiet-in|spin/.test(d.value) &&
        /\d(\.\d+)?m?s\b|\bease\b/.test(d.value.replace(/var\([^()]*\)/g, '')),
    );
    expect(off.map((d) => `${d.f}: ${d.prop}: ${d.value}`)).toEqual([]);
  });
  it('Textgrößen nur über --fs-* (große Anzeigen ab 30px ausgenommen)', () => {
    const off = decls.filter((d) => d.prop === 'font-size' && px(d.value).some((n) => n < 30));
    expect(off.map((d) => `${d.f}: ${d.value}`)).toEqual([]);
  });
  it('Schriftstärke nur über --fw-*', () => {
    const off = decls.filter((d) => d.prop === 'font-weight' && !/^(var\(--fw-[a-z]+\)|normal|inherit)( !important)?$/.test(d.value));
    expect(off.map((d) => `${d.f}: ${d.value}`)).toEqual([]);
  });
  it('Zeilenhöhe über --lh-* (1 für Symbole/Plaketten, px nur für feste Höhen)', () => {
    const off = decls.filter(
      (d) => d.prop === 'line-height' && !/^(var\(--lh-(tight|snug|body)\)|1|inherit|normal|\d+px|calc\(.*\))$/.test(d.value),
    );
    expect(off.map((d) => `${d.f}: ${d.value}`)).toEqual([]);
  });
  it('Buchstabenabstand über --ls-* (PIN-Feld und Sterne-Reihe ausgenommen)', () => {
    const own = new Set(['family.css: 0.2em', 'kidday.css: -2px']);
    const off = decls.filter(
      (d) =>
        d.prop === 'letter-spacing' &&
        !/^(var\(--ls-(tight|wide|caps)\)|0|inherit|normal)$/.test(d.value) &&
        !own.has(`${d.f}: ${d.value}`),
    );
    expect(off.map((d) => `${d.f}: ${d.value}`)).toEqual([]);
  });
  it('Farbe der Schulferien kommt aus --school', () => {
    expect(readFileSync(new URL('vacation.css', dir), 'utf8')).not.toMatch(/#3a8fb7/i);
  });
});
