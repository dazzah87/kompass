// Ein Stil-Name gehört einem Bereich. Anlass: Senderlogos hießen `.logo` wie das Zeichen in der Leiste und erbten dessen Abstand –
// beim Senderwechsel sprang die ganze Anzeige. Wer einen neuen Namen braucht, stellt den Bereich voran (`.home-…`, `.kid-…`).
import { describe, expect, it } from 'vitest';
import { SHEETS, sheet } from './sheet.ts';

/** Bausteine und Regeln für alle Bereiche: dürfen überall vorkommen */
const SHARED = ['components', 'forms', 'touch', 'utils', 'theme', 'motion', 'scroll', 'header'];
/** Bewusst in zwei Bereichen (z. B. iPhone-Anpassungen in layout/phone*.css). Die Liste darf nur schrumpfen */
const KNOWN = [
  'adv-toggle badges chip-btn dayhead hdr hdr-title kid-face kid-head kid-more kid-stars logo mbar mchip mini-player mkw month',
  'period settings tab tabs tg-body tiles',
].flatMap((s) => s.split(' '));

const area = (file: string) => file.replace('.css', '').split('-')[0]!;

/** Namen mit einer Regel, die überall gilt (`.x { … }`), die auch in einem anderen Bereich vorkommen */
export function clashes(sheets: { area: string; css: string }[]): string[] {
  const global = new Map<string, Set<string>>();
  const used = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, name: string, a: string) => m.set(name, (m.get(name) ?? new Set()).add(a));
  for (const { area: a, css } of sheets) {
    const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{/g)].map((m) => m[1]!.trim());
    for (const rule of rules.filter((r) => !r.startsWith('@'))) {
      for (const [, name] of rule.matchAll(/\.([a-z][\w-]*)/g)) add(used, name!, a);
      for (const sel of rule.replace(/\([^()]*\)/g, '').split(',')) {
        const name = /^\.([\w-]+)(?:::?[\w-]+)*$/.exec(sel.trim())?.[1];
        if (name) add(global, name, a);
      }
    }
  }
  const own = (s: Set<string> | undefined) => [...(s ?? [])].filter((a) => !SHARED.includes(a));
  return [...global]
    .filter(([name, areas]) => own(areas).length > 0 && own(used.get(name)).length > 1)
    .map(([name]) => name)
    .sort();
}

describe('Stil-Namen', () => {
  const found = clashes(SHEETS.map((f) => ({ area: area(f), css: sheet(f) })));
  it('kein neuer Name in zwei Bereichen', () => expect(found.filter((n) => !KNOWN.includes(n))).toEqual([]));
  it('Liste der Ausnahmen ist aktuell', () => expect(KNOWN.filter((n) => !found.includes(n))).toEqual([]));
  it('Gegenprobe: der alte Fall fällt auf, Bausteine und eigene Namen nicht', () => {
    const layout = { area: 'layout', css: '.logo { margin: 0 0 16px; }' };
    expect(clashes([layout, { area: 'home', css: '.home-cover.logo { background: red; }' }])).toEqual(['logo']);
    expect(clashes([layout, { area: 'home', css: '.home-cover.has-logo {}' }])).toEqual([]);
    expect(
      clashes([
        { area: 'components', css: '.btn {}' },
        { area: 'home', css: '.home .btn {}' },
      ]),
    ).toEqual([]);
  });
});
