import { describe, expect, it } from 'vitest';
import { fmtDays, leaveStates, parseDays, setLeave } from './leave.ts';

type Ev = Parameters<typeof leaveStates>[1][number];
const ev = (title: string, start: string, end: string, memberIds: string[] = []): Ev =>
  ({ title, start, end, allDay: true, memberIds, origin: 'local', calendarName: '' }) as Ev;
const a = { id: 'a', leave: { days: 30, carry: { '2027': 5 } } };
const b = { id: 'b', leave: { days: 28, carry: {} } };
const of = (events: Ev[], year = 2027) => leaveStates([a, b, { id: 'c' }], events, year, 'BE');

describe('leaveStates', () => {
  it('Anspruch jedes Jahr neu, Resturlaub nur im eingetragenen Jahr; ohne Anspruch kein Stand', () => {
    expect(of([]).get('a')).toEqual({ carry: 5, total: 35, planned: 0, left: 35 });
    expect(of([], 2028).get('a')).toEqual({ carry: 0, total: 30, planned: 0, left: 30 });
    expect(of([]).has('c')).toBe(false);
  });
  it('zählt Arbeitstage: ohne Wochenende und Feiertag (auch wenn Feiertage im Kalender aus sind)', () => {
    // Mo 3.5. – So 9.5.2027, Do 6.5. ist Christi Himmelfahrt
    expect(of([ev('Urlaub', '2027-05-03', '2027-05-10', ['a'])]).get('a')).toMatchObject({ planned: 4, left: 31 });
  });
  it('Familien-Urlaub zählt für alle, eigener nur für die Person, Überlappung einmal', () => {
    const s = of([ev('Urlaub', '2027-07-12', '2027-07-17'), ev('Urlaub', '2027-07-15', '2027-07-20', ['a'])]);
    expect([s.get('a')!.planned, s.get('b')!.planned]).toEqual([6, 5]);
  });
  it('Urlaub über Silvester zählt in jedem Jahr nur dessen Tage', () => {
    const e = [ev('Urlaub', '2026-12-28', '2027-01-09', ['a'])];
    expect(of(e, 2026).get('a')!.planned).toBe(4); // Mo 28. – Do 31.12.
    expect(of(e, 2027).get('a')!.planned).toBe(5); // Mo 4. – Fr 8.1. (Neujahr frei)
  });
  it('„frei“ (Ausgleichstag) kostet keinen Urlaubstag, auch nicht im Familien-Urlaub', () => {
    const friday = ev('Nutzer 1 frei', '2027-07-16', '2027-07-17', ['a']);
    expect(of([friday]).get('a')!.planned).toBe(0);
    const s = of([friday, ev('Urlaub', '2027-07-12', '2027-07-17')]);
    expect([s.get('a')!.planned, s.get('b')!.planned]).toEqual([4, 5]);
    // ausdrücklich Urlaub: im Titel oder per Schalter
    expect(of([ev('Nutzer 1 frei (Urlaub)', '2027-07-16', '2027-07-17', ['a'])]).get('a')!.planned).toBe(1);
    expect(of([{ ...friday, local: { vacation: true } } as Ev]).get('a')!.planned).toBe(1);
  });
  it('mehr verplant als da ⇒ negativ', () => {
    const s = leaveStates([{ id: 'a', leave: { days: 2, carry: {} } }], [ev('Urlaub', '2027-07-12', '2027-07-17')], 2027, 'BE');
    expect(s.get('a')!.left).toBe(-3);
  });
  it('Dienstreise im Familien-Urlaub kostet keinen Urlaubstag', () => {
    const s = of([ev('Urlaub', '2027-07-12', '2027-07-17'), ev('Dienstreise Köln', '2027-07-12', '2027-07-14', ['a'])]);
    expect([s.get('a')!.planned, s.get('b')!.planned]).toEqual([3, 5]);
  });
});

describe('setLeave', () => {
  it('Anspruch und Resturlaub getrennt ändern; halbe Tage; 0 entfernt', () => {
    const one = setLeave(undefined, { days: 30 }, 2026);
    expect(one).toEqual({ ok: true, v: { days: 30, carry: {} } });
    const two = setLeave({ days: 30, carry: {} }, { year: 2027, carry: 2.5 }, 2026);
    expect(two).toEqual({ ok: true, v: { days: 30, carry: { 2027: 2.5 } } });
    expect(setLeave({ days: 30, carry: { 2027: 2.5 } }, { year: 2027, carry: 0 }, 2026)).toEqual({ ok: true, v: { days: 30, carry: {} } });
    expect(setLeave({ days: 30, carry: {} }, { days: 0 }, 2026)).toEqual({ ok: true, v: undefined });
  });
  it('lehnt Unsinn ab', () => {
    for (const p of [
      { days: -1 },
      { days: 101 },
      { days: 1.3 },
      { carry: 3 },
      { year: 2027 },
      { year: 2030, carry: 3 },
      { year: 2026.5, carry: 3 },
    ])
      expect(setLeave(undefined, p, 2026).ok, JSON.stringify(p)).toBe(false);
  });
  it('Zahlen prüfen und anzeigen', () => {
    expect([parseDays(2.5), parseDays('3'), parseDays(Number.NaN)]).toEqual([2.5, undefined, undefined]);
    expect(fmtDays(2.5)).toBe('2,5');
  });
});
