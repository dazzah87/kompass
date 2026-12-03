import { describe, expect, it } from 'vitest';
import { describe as wx } from './weather';

describe('Wettercodes (WMO)', () => {
  it.each([[0, 'Klar'], [2, 'Teils bewölkt'], [3, 'Bedeckt'], [45, 'Nebel'], [53, 'Nieselregen'], [63, 'Regen'], [81, 'Schauer'], [73, 'Schnee'], [95, 'Gewitter'], [999, 'Wechselhaft']])(
    '%i -> %s', (code, label) => expect(wx(code).label).toBe(label));
  it('Nacht-Symbol bei klarem Himmel', () => expect(wx(0, false).icon).not.toBe(wx(0, true).icon));
});
