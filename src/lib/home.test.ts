import { describe, expect, it } from 'vitest';
import { homeCal } from './home';

const now = new Date(2026, 11, 7, 9);
const old = new Date(2026, 9, 1);

describe('homeCal', () => {
  it('Logo: gewählte Ansicht bleibt, zurück auf heute', () => {
    expect(homeCal({ anchor: old, mode: 'week' }, now, true)).toEqual({ anchor: now, mode: 'week' });
    expect(homeCal({ anchor: old, mode: 'month' }, now, true)).toEqual({ anchor: now, mode: 'month' });
  });
  it('Logo ohne gewählte Ansicht: Startansicht', () => {
    expect(homeCal({ anchor: old, mode: null }, now, true)).toEqual({ anchor: now, mode: null });
  });
  it('Leerlauf: zurück zur eingestellten Startansicht', () => {
    expect(homeCal({ anchor: old, mode: 'week' }, now, false)).toEqual({ anchor: now, mode: null });
  });
});
