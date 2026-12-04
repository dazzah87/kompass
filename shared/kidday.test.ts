import { describe, expect, it } from 'vitest';
import { choreIcon, slotOf, weekStars } from './kidday.ts';

describe('choreIcon', () => {
  it('nimmt ein vorhandenes Emoji, sonst ein passendes Bild', () => {
    expect(choreIcon('🦷 Zähne putzen')).toEqual({ icon: '🦷', text: 'Zähne putzen' });
    expect(choreIcon('Zähne putzen')).toEqual({ icon: '🦷', text: 'Zähne putzen' });
    expect(choreIcon('Schultasche packen').icon).toBe('🎒');
    expect(choreIcon('Bett machen').icon).toBe('🛏️');
    expect(choreIcon('Etwas Neues')).toEqual({ icon: '⭐', text: 'Etwas Neues' });
    expect(choreIcon('👨‍👩‍👧 Familienrunde').icon).toBe('👨‍👩‍👧');
  });
});

describe('slotOf', () => {
  it('nach Uhrzeit der Erinnerung', () => {
    expect(slotOf({ remind: { time: '07:00' } })).toBe('Morgens');
    expect(slotOf({ remind: { time: '13:30' } })).toBe('Mittags');
    expect(slotOf({ remind: { time: '19:00' } })).toBe('Abends');
    expect(slotOf({ remind: null })).toBe('Heute');
  });
});

describe('weekStars', () => {
  it('zählt nur diese Woche und dieses Kind', () => {
    const log = [
      { todoId: 'a', memberId: 'm-3', day: '2026-12-07' },
      { todoId: 'b', memberId: 'm-3', day: '2026-12-08' },
      { todoId: 'a', memberId: 'm-3', day: '2026-12-01' },
      { todoId: 'c', memberId: 'm-2', day: '2026-12-08' },
    ];
    expect(weekStars(log, 'm-3', '2026-12-07')).toBe(2);
  });
});
