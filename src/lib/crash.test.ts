import { describe, expect, it } from 'vitest';
import { crashFilter, crashReport } from './crash';

describe('Absturz-Meldung', () => {
  it('nimmt Fehler, Text oder nichts; kürzt lange Meldungen', () => {
    expect(crashReport(new Error('Boom'), 'calendar', '1.0')).toMatchObject({ message: 'Boom', view: 'calendar', version: '1.0' });
    expect(crashReport('kaputt', 'chores', '1.0').message).toBe('kaputt');
    expect(crashReport(undefined, 'chores', '1.0').message).toBe('Unbekannter Fehler');
    expect(crashReport(new Error('x'.repeat(999)), 'v', '1').message).toHaveLength(300);
  });
  it('dieselbe Ursache im selben Bereich nur einmal pro Minute', () => {
    const send = crashFilter(60_000);
    const r = crashReport(new Error('Boom'), 'calendar', '1');
    expect(send(r, 0)).toBe(true);
    expect(send(r, 30_000)).toBe(false);
    expect(send({ ...r, view: 'chores' }, 30_000)).toBe(true);
    expect(send(r, 61_000)).toBe(true);
  });
});
