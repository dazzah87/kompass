import { describe, expect, it } from 'vitest';
import { gearTarget } from './gear';

describe('gearTarget', () => {
  it('öffnet die Einstellungen von jeder Ansicht', () => {
    expect(gearTarget('calendar', 'calendar')).toBe('settings');
    expect(gearTarget('chores', 'calendar')).toBe('settings');
  });
  it('zweites Tippen führt zurück zur vorherigen Ansicht', () => {
    expect(gearTarget('settings', 'chores')).toBe('chores');
  });
  it('ohne vorherige Ansicht (direkt per Link geöffnet) zurück zum Kalender', () => {
    expect(gearTarget('settings', 'settings')).toBe('calendar');
  });
});
