import { describe, expect, it } from 'vitest';
import { choreIcon, showsToday, slotOf, weekStars } from './kidday.ts';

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

describe('showsToday', () => {
  const base = { done: false, doneAt: null };
  const tue = '2026-12-08'; // Dienstag
  it('nur an ihrem Tag; erledigte von heute bleiben', () => {
    expect(showsToday({ ...base, repeat: 'weekly', remind: { time: '18:00', weekday: 2 } }, tue)).toBe(true);
    expect(showsToday({ ...base, repeat: 'weekly', remind: { time: '18:00', weekday: 2 } }, '2026-12-07')).toBe(false);
    expect(showsToday({ ...base, repeat: 'weekly', remind: null }, '2026-12-07')).toBe(true);
    expect(showsToday({ ...base, repeat: 'monthly', remind: { time: '08:00', monthDay: 8 } }, tue)).toBe(true);
    expect(showsToday({ ...base, repeat: 'monthly', remind: { time: '08:00', monthDay: 9 } }, tue)).toBe(false);
    expect(showsToday({ ...base, repeat: 'none', remind: { time: '08:00', date: '2026-12-10' } }, tue)).toBe(false);
    expect(showsToday({ ...base, repeat: 'none', remind: { time: '08:00', date: '2026-12-01' } }, tue)).toBe(true); // überfällig
    expect(showsToday({ repeat: 'weekly', remind: { time: '18:00', weekday: 2 }, done: true, doneAt: 'x' }, '2026-12-09', '2026-12-09')).toBe(true);
    expect(showsToday({ ...base, repeat: 'daily', remind: null }, tue)).toBe(true);
  });
});
