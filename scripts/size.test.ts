// Dateigrößen, gezählt am formatierten Code (scripts/format.sh): höchstens MAX_LINES Zeilen je Datei.
// Ältere, größere Dateien stehen in GROWN mit ihrem Stand vom 19.12.2026 – sie dürfen nur noch schrumpfen.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

export const MAX_LINES = 250;

/** Bis zum Aufteilen geduldet: Höchststand je Datei (nach dem Verkleinern hier senken oder streichen) */
const GROWN: Record<string, number> = {
  'server/migrations.ts': 289,
  'src/components/ui.tsx': 268,
  'src/components/school/TimetableEditor.tsx': 253,
  'src/styles/calendar.css': 1363,
  'src/styles/components.css': 442,
  'src/styles/contacts.css': 572,
  'src/styles/family.css': 268,
  'src/styles/forms.css': 617,
  'src/styles/home.css': 774,
  'src/styles/kidday.css': 690,
  'src/styles/layout.css': 926,
  'src/styles/settings.css': 687,
  'src/styles/start.css': 342,
  'src/styles/theme.css': 338,
  'src/styles/vacation.css': 771,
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
    expect(limitFor('src/styles/calendar.css')).toBe(1363);
  });
});
