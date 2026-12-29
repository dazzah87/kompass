// Dateigrößen, gezählt am formatierten Code (scripts/format.sh): höchstens MAX_LINES Zeilen je Datei.
// Ältere, größere Dateien stehen in GROWN mit ihrem Höchststand – sie dürfen nur noch schrumpfen.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

export const MAX_LINES = 250;

/** Bis zum Aufteilen geduldet: Höchststand je Datei (nach dem Verkleinern hier senken oder streichen) */
const GROWN: Record<string, number> = {
  'server/migrations.ts': 277,
  'src/components/ui.tsx': 261,
};

/** Erlaubte Zeilen einer Datei */
export const limitFor = (file: string) => GROWN[file] ?? MAX_LINES;

const lines = (file: string) => readFileSync(file, 'utf8').split('\n').length - 1;

let files: string[] = [];
try {
  files = execFileSync('git', ['ls-files', 'server', 'shared', 'src'], { encoding: 'utf8' })
    .split('\n')
    .filter((f) => /\.(ts|tsx|css)$/.test(f) && !/\.test\.tsx?$/.test(f));
} catch {
  // ohne git nichts zu prüfen
}

describe('Dateigrößen', () => {
  it('findet die Dateien', () => expect(files.length).toBeGreaterThan(100));
  it(`höchstens ${MAX_LINES} Zeilen, ältere große Dateien nur kleiner`, () => {
    const tooBig = files.filter((f) => lines(f) > limitFor(f)).map((f) => `${f}: ${lines(f)} > ${limitFor(f)}`);
    expect(tooBig).toEqual([]);
  });
  it('Liste der Ausnahmen ist aktuell (gestrichene oder geschrumpfte Dateien senken)', () => {
    const stale = Object.entries(GROWN).filter(([f, max]) => !files.includes(f) || lines(f) < max);
    expect(stale.map(([f]) => f)).toEqual([]);
  });
  it('Gegenprobe: ohne Eintrag gilt die Grenze', () => {
    expect(limitFor('src/neu.ts')).toBe(MAX_LINES);
    expect(limitFor('src/components/ui.tsx')).toBe(261);
  });
});
