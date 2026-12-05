import { describe, expect, it } from 'vitest';
import { calMotion } from './calMotion';

describe('calMotion (sanfte Übergänge)', () => {
  it('blättern: vor ⇒ von rechts, zurück ⇒ von links, gleicher Zeitraum ⇒ nichts', () => {
    expect(calMotion({ mode: 'week', start: '2027-03-01' }, { mode: 'week', start: '2027-03-08' })).toBe('from-right');
    expect(calMotion({ mode: 'week', start: '2027-03-08' }, { mode: 'week', start: '2027-03-01' })).toBe('from-left');
    expect(calMotion({ mode: 'week', start: '2027-03-08' }, { mode: 'week', start: '2027-03-08' })).toBe('');
  });
  it('Ansicht wechseln: feiner ⇒ hinein, gröber ⇒ heraus (auch Monat → Tag beim Antippen)', () => {
    expect(calMotion({ mode: 'week', start: '2027-03-01' }, { mode: 'day', start: '2027-03-03' })).toBe('zoom-in');
    expect(calMotion({ mode: 'month', start: '2027-03-01' }, { mode: 'day', start: '2027-03-17' })).toBe('zoom-in');
    expect(calMotion({ mode: 'week', start: '2027-03-01' }, { mode: 'month', start: '2027-03-01' })).toBe('zoom-out');
    expect(calMotion({ mode: 'week', start: '2027-03-01' }, { mode: '2week', start: '2027-03-01' })).toBe('zoom-out');
  });
});
