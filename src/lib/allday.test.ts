import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../shared/types';
import { allDayRows } from './allday';

const ev = (id: string, start: string, end: string): CalendarEvent =>
  ({ id, title: id, start, end, allDay: true, memberIds: [], origin: 'local', calendarId: null });
// Woche Mo 21. – So 27.12.2026, wie im Beispiel: Urlaub, Ferien, zwei kurze in einer Zeile, darunter noch einer
const week = Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 21 + i));
const urlaub = ev('urlaub', '2026-12-21', '2027-01-04');
const ferien = ev('ferien', '2026-12-23', '2027-01-09');
const kita = ev('kita', '2026-12-23', '2026-12-25');
const fest = ev('fest', '2026-12-25', '2026-12-26');
const reise = ev('reise', '2026-12-26', '2026-12-29');
const extra = ev('extra', '2026-12-25', '2026-12-27');

describe('allDayRows (Ganztags-Zeile in Woche/Tag)', () => {
  it('packt kurze Termine in freie Zeilen', () => {
    const r = allDayRows([urlaub, ferien, kita, fest, reise], week);
    expect(r.bars.map((b) => `${b.e.id}@${b.lane}`)).toEqual(['urlaub@0', 'ferien@1', 'kita@2', 'fest@2', 'reise@2']);
    expect([r.lanes, r.overflow, r.more]).toEqual([3, false, []]);
  });
  it('mehr als 3 Zeilen: 2 Zeilen bleiben, darunter „+N“ je Tag statt abgeschnittener Balken', () => {
    const r = allDayRows([urlaub, ferien, kita, fest, reise, extra], week);
    expect(r.overflow).toBe(true);
    expect(r.lanes).toBe(3);
    expect(r.bars.map((b) => b.e.id)).toEqual(['urlaub', 'ferien']);
    // Mi/Do: Kita; Fr: Fest + Extra; Sa: Reise + Extra; So: Reise
    expect(r.more).toEqual([{ col: 3, count: 1 }, { col: 4, count: 1 }, { col: 5, count: 2 }, { col: 6, count: 2 }, { col: 7, count: 1 }]);
  });
  it('aufgeklappt: alle Zeilen, kein „+N“', () => {
    const r = allDayRows([urlaub, ferien, kita, fest, reise, extra], week, 3, true);
    expect([r.bars.length, r.lanes, r.more.length, r.overflow]).toEqual([6, 4, 0, true]);
  });
});
