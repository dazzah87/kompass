import { describe, expect, it } from 'vitest';
import { FLOOR, KNOWN, tooLow, type Summary } from './coverage-floor.ts';

const f = (lines: number, branches: number, totals = 10) => ({
  lines: { total: totals, pct: lines },
  branches: { total: totals, pct: branches },
});

describe('Abdeckung je Datei', () => {
  it('meldet Dateien unter der Grenze mit Namen und Wert', () => {
    const s: Summary = { total: f(99, 99), '/repo/server/a.ts': f(79.9, 90), '/repo/src/lib/b.ts': f(100, 59) };
    expect(tooLow(s, '/repo', {})).toEqual(['server/a.ts: Zeilen 79.9 % < 80 %', 'src/lib/b.ts: Verzweigungen 59 % < 60 %']);
  });
  it('Gegenprobe: an der Grenze ist gut; leere Dateien (nur Typen) zählen nicht', () => {
    const s: Summary = { '/repo/a.ts': f(FLOOR.lines, FLOOR.branches), '/repo/types.ts': f(0, 0, 0) };
    expect(tooLow(s, '/repo', {})).toEqual([]);
  });
  it('ältere Ausnahmen gelten mit ihrem eigenen Stand – darunter fällt auf', () => {
    const known = { 'server/alt.ts': { lines: 25, branches: 22 } };
    expect(tooLow({ '/repo/server/alt.ts': f(25, 22) }, '/repo', known)).toEqual([]);
    expect(tooLow({ '/repo/server/alt.ts': f(24, 22) }, '/repo', known)).toHaveLength(1);
  });
  it('keine Ausnahme liegt über der allgemeinen Grenze', () => {
    for (const v of Object.values(KNOWN)) {
      expect(v.lines).toBeLessThanOrEqual(FLOOR.lines);
      expect(v.branches).toBeLessThanOrEqual(FLOOR.branches);
    }
  });
  it('Ausnahme, die gar nicht gemessen wird (Datei umgezogen), fällt auf', () => {
    const known = { 'server/weg.ts': { lines: 25, branches: 22 } };
    expect(tooLow({ '/repo/server/da.ts': f(100, 100) }, '/repo', known)).toEqual([
      'server/weg.ts: steht als Ausnahme in der Liste, wird aber nicht gemessen',
    ]);
  });
});
