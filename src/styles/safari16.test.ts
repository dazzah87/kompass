// Wand-iPad läuft mit iPadOS 16: CSS-Werte, die Safari 16 nicht kennt, lassen die ganze Zeile wegfallen – ohne Fehlermeldung.
// Die breite Prüfung gegen Browser-Daten macht eslint (`css/use-baseline` in eslint.config.js). Hier steht, was jene nicht sieht:
// Werte, die schon einmal durchgerutscht sind, und Eigenschaften, die Safari 16 nur mit „-webkit-“ davor kennt.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('./', import.meta.url);
const sheets = readdirSync(dir)
  .filter((f) => f.endsWith('.css'))
  .map((f) => ({ f, css: readFileSync(new URL(f, dir), 'utf8') }));
/** Sicher ausrichten („safe center“) kann Safari erst ab 17.6 – stattdessen margin: auto am Kind */
const SAFE_ALIGN = /(?:place|align|justify)-(?:items|content|self)\s*:[^;}]*\bsafe\b/;
/** Safari 16 kennt diese nur mit „-webkit-“ davor (ohne erst ab 17 bzw. 18) – beide Schreibweisen gehören in denselben Block */
const NEEDS_PREFIX = ['user-select', 'hyphens', 'backdrop-filter', 'line-clamp'];
/** Blöcke, in denen eine der Eigenschaften ohne ihren „-webkit-“-Zwilling steht */
export function missingPrefix(css: string): string[] {
  const blocks = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]*\{[^{}]*\}/g) ?? [];
  return blocks.flatMap((b) => {
    const props = [...b.matchAll(/(?:^|[;{\s])(-webkit-)?([a-z-]+)\s*:/g)].map((m) => (m[1] ?? '') + m[2]);
    return NEEDS_PREFIX.filter((p) => props.includes(p) && !props.includes(`-webkit-${p}`)).map(
      (p) => `${p} in „${(b.split('{')[0] ?? '').trim()}“`,
    );
  });
}

describe('CSS für Safari 16', () => {
  it('findet die Stilvorlagen', () => expect(sheets.length).toBeGreaterThan(5));
  it.each(sheets)('$f: keine Ausrichtung mit „safe“', ({ css }) => expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(SAFE_ALIGN));
  it.each(sheets)('$f: „-webkit-“-Zwilling steht daneben', ({ css }) => expect(missingPrefix(css)).toEqual([]));
  it('Gegenprobe: fehlender Zwilling fällt auf, vorhandener nicht', () => {
    expect(missingPrefix('.a { color: red; user-select: none; }')).toEqual(['user-select in „.a“']);
    expect(missingPrefix('.a { -webkit-user-select: none; user-select: none; } .b { -webkit-line-clamp: 2; }')).toEqual([]);
  });
  it('Gegenprobe: erkennt die frühere Zeile', () => expect('.modal-bg { display: grid; place-items: safe center; }').toMatch(SAFE_ALIGN));
});
