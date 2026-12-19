// Gemeinsamer Teil der Kalenderquellen: Status und letzter guter Stand (server/sourceStatus.ts)
import { beforeEach, describe, expect, it } from 'vitest';
import { lastGood, noteStatus, type SourceStatus } from './sourceStatus.ts';
import { testApp } from './test-utils';

const ev = (start: string, end = start) => ({ start, end });
const from = new Date('2026-12-01T00:00:00Z'),
  to = new Date('2026-12-08T00:00:00Z');

beforeEach(() => {
  testApp();
});

describe('noteStatus', () => {
  it('meldet nur einen Wechsel; ok setzt „zuletzt geladen“', () => {
    const s: SourceStatus = { lastSync: null, lastError: null, lastErrorKind: null };
    expect(noteStatus(s, 'weg', 'network')).toBe(true);
    expect(noteStatus(s, 'weg', 'network')).toBe(false);
    expect(noteStatus(s, 'weg', 'denied')).toBe(true); // anderer Grund
    expect(s.lastSync).toBeNull();
    expect(noteStatus(s, null, 'denied')).toBe(true);
    expect(s).toMatchObject({ lastError: null, lastErrorKind: null });
    expect(s.lastSync).toBeTruthy();
  });
});

describe('lastGood', () => {
  const events = [ev('2026-11-20T10:00:00Z'), ev('2026-12-03T10:00:00Z')];
  it('ohne Stand: leer und als fehlend gemeldet', () => {
    const missing: string[] = [];
    expect(lastGood(undefined, from, to, 'Link', missing)).toEqual([]);
    expect(missing).toEqual(['Link']);
  });
  it('Stand ohne Fenster (ganze Datei): Termine im Zeitraum, nichts fehlt', () => {
    const missing: string[] = [];
    expect(lastGood({ events }, from, to, 'Link', missing)).toEqual([events[1]]);
    expect(missing).toEqual([]);
  });
  it('Fenster deckt den Zeitraum nicht ganz ab: Termine trotzdem, aber als fehlend gemeldet', () => {
    const missing: string[] = [];
    const span = { from: Date.parse('2026-12-02'), to: Date.parse('2027-01-01') };
    expect(lastGood({ events, span }, from, to, 'Konto', missing)).toEqual([events[1]]);
    expect(missing).toEqual(['Konto']);
    const ok: string[] = [];
    lastGood({ events, span: { from: +from, to: +to } }, from, to, 'Konto', ok);
    expect(ok).toEqual([]);
  });
});
