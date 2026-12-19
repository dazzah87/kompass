import { describe, expect, it } from 'vitest';
import { stampConsole } from './logTime';

describe('Protokoll mit Uhrzeit', () => {
  it('stellt jeder Zeile die Ortszeit voran, Inhalt bleibt unverändert', () => {
    const lines: unknown[][] = [];
    const con = {
      log: (...a: unknown[]) => lines.push(a),
      warn: (...a: unknown[]) => lines.push(a),
      error: (...a: unknown[]) => lines.push(a),
    };
    stampConsole(con, () => new Date(2026, 11, 6, 9, 5, 7));
    con.log('Start');
    con.error('Fehler', 42);
    expect(lines).toEqual([
      ['2026-12-06 09:05:07', 'Start'],
      ['2026-12-06 09:05:07', 'Fehler', 42],
    ]);
  });
  it('ohne vorgegebene Uhr: die jetzige Zeit', () => {
    const lines: unknown[][] = [];
    const con = { log: (...a: unknown[]) => lines.push(a), warn: () => {}, error: () => {} };
    stampConsole(con);
    con.log('x');
    expect(lines[0]![0]).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });
});
