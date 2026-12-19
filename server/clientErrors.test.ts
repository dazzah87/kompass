import { beforeEach, describe, expect, it } from 'vitest';
import { REPORT_LIMIT, REPORT_WINDOW_MS, allowReport, logLine, resetReports } from './clientErrors';

beforeEach(resetReports);

describe('App-Abstürze im Server-Log', () => {
  it('bremst je Sitzung: höchstens REPORT_LIMIT Meldungen im Zeitfenster, danach wieder frei', () => {
    const t = 1_000_000;
    for (let i = 0; i < REPORT_LIMIT; i++) expect(allowReport('s1', t + i)).toBe(true);
    expect(allowReport('s1', t + 100)).toBe(false);
    expect(allowReport('s2', t + 100)).toBe(true); // andere Sitzung unabhängig
    expect(allowReport('s1', t + REPORT_WINDOW_MS + 1)).toBe(true);
  });
  it('eine Zeile, gekürzt, ohne Steuerzeichen; fehlende Felder als „?“', () => {
    const line = logLine(
      { message: 'Boom\nzweite Zeile', stack: 'a\nb\nc', view: 'calendar', version: '0.2.0' },
      'Wand',
      new Date('2026-12-06T01:00:00Z'),
    );
    expect(line).toBe('[app-fehler] 2026-12-06T01:00:00.000Z Wand · calendar · v0.2.0 · Boom zweite Zeile · a | b | c');
    expect(logLine({}, 'x', new Date(0))).toContain('· ? · v? · unbekannt');
    expect(logLine({ message: 'x'.repeat(1000) }, 'x').length).toBeLessThan(500);
  });
});
