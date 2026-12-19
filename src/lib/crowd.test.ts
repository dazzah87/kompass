import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../shared/types';
import { crowds } from './crowd';
import { layoutDay } from './layout';

const day = new Date(2026, 11, 7);
const ev = (id: string, h: number, m: number, minutes: number) => {
  const s = new Date(2026, 11, 7, h, m);
  return {
    id,
    title: id,
    start: s.toISOString(),
    end: new Date(+s + minutes * 60_000).toISOString(),
    allDay: false,
    memberIds: [],
  } as unknown as CalendarEvent;
};
const place = (list: CalendarEvent[]) => layoutDay(list, day, 46, 7, 21);

describe('Sammelkarte bei vielen gleichzeitigen Terminen', () => {
  it('zwei gleichzeitige Termine bleiben einzeln (halbe Breite ist lesbar)', () => {
    const r = crowds(place([ev('a', 10, 0, 60), ev('b', 10, 15, 30)]));
    expect(r.crowds).toHaveLength(0);
    expect(r.single).toHaveLength(2);
  });
  it('drei gleichzeitige ⇒ eine Karte mit allen dreien, nach Beginn; anderes bleibt einzeln', () => {
    const r = crowds(place([ev('c', 10, 10, 30), ev('a', 10, 0, 60), ev('b', 10, 5, 45), ev('später', 15, 0, 60)]));
    expect(r.crowds).toHaveLength(1);
    expect(r.crowds[0]!.items.map((p) => p.e.id)).toEqual(['a', 'b', 'c']);
    expect(r.crowds[0]).toMatchObject({ left: 0, width: 1 });
    expect(r.single.map((p) => p.e.id)).toEqual(['später']);
  });
  it('Karte reicht vom frühesten Beginn bis zum spätesten Ende', () => {
    const [c] = crowds(place([ev('a', 10, 0, 60), ev('b', 10, 0, 120), ev('c', 10, 0, 30)])).crowds;
    expect(c!.top).toBe(3 * 46);
    expect(c!.height).toBeCloseTo(2 * 46 - 0, 0);
  });
});
