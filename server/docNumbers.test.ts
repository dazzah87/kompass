// Zahlen in der Doku: Grenzen müssen zum Code passen, Messwerte (Anzahl Tests, Zeilen, Abdeckung) gehören gar nicht hinein – sie veralten.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLOOR } from '../scripts/coverage-floor.ts';
import { MAX_JSON_BYTES } from './app.ts';

const ROOT = join(import.meta.dirname, '..');
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const MAX_LINES = /MAX_LINES = (\d+)/.exec(read('scripts/size.test.ts'))![1];
/** Doku zum Ist-Stand; CHANGELOG und ENTSCHEIDUNGEN erzählen Vergangenes und dürfen Zahlen von damals nennen */
const LIVE = [
  'CLAUDE.md',
  'README.md',
  ...readdirSync(join(ROOT, 'docs'))
    .filter((f) => f.endsWith('.md') && f !== 'ENTSCHEIDUNGEN.md')
    .map((f) => `docs/${f}`),
];
/** Messwerte, die nur am Tag des Schreibens stimmen */
export const MEASURED = /\d[\d  .]*\s(?:Tests\b|Testdateien|Zeilen Code|Browser-Testdateien)|Abdeckung \d+ ?%/;

describe('Zahlen in der Doku', () => {
  it.each(LIVE)('%s: keine Messwerte von Hand', (f) =>
    expect(
      read(f)
        .split('\n')
        .filter((l) => MEASURED.test(l)),
    ).toEqual([]),
  );
  it('Gegenprobe: erkennt Messwerte, lässt Grenzen stehen', () => {
    expect('213 Testdateien mit gut 1 800 Tests').toMatch(MEASURED);
    expect('rund 21 000 Zeilen Code').toMatch(MEASURED);
    expect('höchstens 250 Zeilen formatiert').not.toMatch(MEASURED);
  });
  it('Abdeckungs-Schwellen in TESTING.md = vitest.config.ts', () => {
    const t = /thresholds: \{ statements: (\d+), branches: (\d+), functions: (\d+), lines: (\d+) \}/.exec(read('vitest.config.ts'))!;
    expect(read('docs/TESTING.md')).toContain(`Anweisungen ${t[1]} %, Zweige ${t[2]} %, Funktionen ${t[3]} %, Zeilen ${t[4]} %`);
  });
  it('Grenze je Datei in TESTING.md = scripts/coverage-floor.ts', () => {
    expect(read('docs/TESTING.md')).toContain(`${FLOOR.lines} % der Zeilen und ${FLOOR.branches} % der Verzweigungen`);
  });
  it.each(['CLAUDE.md', 'docs/GUIDELINES.md'])('Dateigröße in %s = scripts/size.test.ts', (f) =>
    expect(read(f)).toContain(`höchstens ${MAX_LINES}`),
  );
  it('Größenlimit in ARCHITECTURE.md = server/app.ts', () =>
    expect(read('docs/ARCHITECTURE.md')).toContain(`${MAX_JSON_BYTES / 1024} KB JSON`));
});
