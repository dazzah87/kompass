import { describe, expect, it } from 'vitest';
import { asEvent } from '../../shared/testEvent';
import type { CalendarEvent } from '../../shared/types';
import { allDayOn, allDayRows } from './allday';

const ev = (id: string, start: string, end: string): CalendarEvent =>
  asEvent({ id, title: id, start, end, allDay: true, memberIds: [], origin: 'local', calendarId: null });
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
    // Fr: Fest + Extra; Sa: Reise + Extra
    expect(r.more).toEqual([
      { col: 5, count: 2 },
      { col: 6, count: 2 },
    ]);
    // nur einer mehr (Mi/Do Kita, So Reise): er steht selbst da, zusammenhängende Tage als ein Balken
    expect(r.bars.map((b) => `${b.e.id}@${b.lane}:${b.col}+${b.span}`)).toEqual([
      'urlaub@0:1+7',
      'ferien@1:3+5',
      'kita@2:3+2',
      'reise@2:7+1',
    ]);
  });
  it('aufgeklappt: alle Zeilen, kein „+N“', () => {
    const r = allDayRows([urlaub, ferien, kita, fest, reise, extra], week, 3, true);
    expect([r.bars.length, r.lanes, r.more.length, r.overflow]).toEqual([6, 4, 0, true]);
  });
});

describe('allDayOn (Leiste in der Tagesansicht)', () => {
  const at = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();
  const timed = (id: string, s: string, e: string): CalendarEvent => asEvent({ ...ev(id, s, e), allDay: false });
  const day = new Date(2026, 11, 25);
  it('Ganztägiges und Mehrtägiges ab 24 Std. an diesem Tag, kurze Termine nicht', () => {
    const list = [urlaub, kita, fest, reise, timed('reise-uhrzeit', at(24, 8), at(26, 18)), timed('kurz', at(25, 9), at(25, 10))];
    expect(allDayOn(list, day).map((e) => e.id)).toEqual(['urlaub', 'fest', 'reise-uhrzeit']);
  });
  it('Ganztags-Termin endet am Tag davor (Ende exklusiv) ⇒ nicht dabei', () => {
    expect(allDayOn([kita], day)).toEqual([]);
  });
});
