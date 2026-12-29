import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../shared/types';
import { boardBudget, boardPlan, boardRoomy, greeting, isPast, nextUp } from './board';

const ev = (title: string, start: string, end: string, memberIds: string[] = [], allDay = false) =>
  ({ id: title, title, start, end, allDay, memberIds }) as CalendarEvent;
const now = new Date(2026, 11, 16, 9, 30);
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();

describe('greeting', () => {
  it('richtet sich nach der Tageszeit', () => {
    expect([3, 5, 10, 11, 17, 18, 23].map(greeting)).toEqual([
      'Gute Nacht',
      'Guten Morgen',
      'Guten Morgen',
      'Guten Tag',
      'Guten Tag',
      'Guten Abend',
      'Guten Abend',
    ]);
  });
});

describe('boardPlan', () => {
  it('Heute und Morgen, Späteres nur als „Als Nächstes“', () => {
    const p = boardPlan(
      [ev('Schwimmen', at(16, 16), at(16, 17)), ev('Ausflug', '2026-12-16', '2026-12-17', [], true), ev('Zahnarzt', at(19, 9), at(19, 10))],
      now,
    );
    expect(p.today.rows.map((r) => r.label)).toEqual(['ganztägig', '16:00']); // Ganztägiges vor den Uhrzeiten
    expect([p.tomorrow.day.getDate(), p.tomorrow.rows.length]).toEqual([17, 0]);
    expect([p.later?.day.getDate(), p.later?.first.e.title]).toEqual([19, 'Zahnarzt']);
  });
  it('Vergangenes steht nicht mehr da (nur als Zahl); zu voll ⇒ „weitere“, Morgen behält zwei Zeilen', () => {
    const today = [7, 8, 10, 11, 12, 13, 14, 15, 16].map((h) => ev(`h${h}`, at(16, h), at(16, h, 30)));
    const tomorrow = [9, 10, 11].map((h) => ev(`m${h}`, at(17, h), at(17, h, 30)));
    const p = boardPlan([...today, ...tomorrow], now, 7);
    // h7 und h8 sind vorbei; von den übrigen 7 passen 5
    expect(p.today.rows.map((r) => r.e.title)).toEqual(['h10', 'h11', 'h12', 'h13', 'h14']);
    expect([p.today.past, p.today.more]).toEqual([2, 2]);
    expect([p.tomorrow.rows.length, p.tomorrow.more]).toEqual([1, 2]); // zwei „weitere“-Zeilen: Morgen gibt eine Zeile ab
    expect(p.later).toBeNull();
  });
  it('„Als Nächstes“ ist neu: was heute oder morgen schon läuft, zählt nicht noch einmal', () => {
    const trip = ev('Ferienlager', '2026-12-16', '2026-12-20', [], true);
    expect(boardPlan([trip, ev('Zahnarzt', at(19, 9), at(19, 10))], now).later?.first.e.title).toBe('Zahnarzt');
    expect(boardPlan([trip], now).later).toBeNull();
  });
  it('Morgen gekürzt: Mehrtägiges von heute weicht zuerst, sonst bleibt es oben stehen', () => {
    const trip = ev('Ferienlager', '2026-12-16', '2026-12-20', [], true);
    const today = [11, 12, 13, 14].map((h) => ev(`h${h}`, at(16, h), at(16, h, 30)));
    const tomorrow = [9, 15].map((h) => ev(`m${h}`, at(17, h), at(17, h, 30)));
    const p = (budget: number) => boardPlan([trip, ...today, ...tomorrow], now, budget).tomorrow;
    expect(p(6).rows.map((r) => r.e.title)).toEqual(['m9']);
    expect(p(6).more).toBe(2);
    expect(p(8).rows.map((r) => r.e.title)).toEqual(['Ferienlager', 'm9', 'm15']);
  });
  it('Heute gekürzt: Ganztägiges weicht vor Terminen mit Uhrzeit, der nächste Termin bleibt immer', () => {
    const bars = ['A', 'B', 'C', 'D', 'E'].map((t) => ev(t, '2026-12-16', '2026-12-17', [], true));
    const timed = [
      ev('Elternabend', at(16, 11), at(16, 12)),
      ev('Fußball', at(16, 16), at(16, 17)),
      ev('Einkaufen', at(16, 18), at(16, 19)),
    ];
    const p = boardPlan([...bars.slice(0, 3), ...timed, ev('X', at(17, 9), at(17, 10)), ev('Y', at(17, 11), at(17, 12))], now, 6);
    expect(p.today.rows.map((r) => r.e.title)).toEqual(['A', 'Elternabend', 'Fußball', 'Einkaufen']);
    expect(p.today.more).toBe(2);
    expect(nextUp(boardPlan([...bars, timed[0]!], now, 3).today.rows, now)?.id).toBe('Elternabend');
  });

  it('was gestern begann und noch läuft, steht bis zum Ende unter Heute (Nachtdienst)', () => {
    const list = [
      ev('Nachtdienst', at(15, 22), at(16, 6)),
      ev('Kino', at(15, 20), at(15, 22)),
      ev('Schwimmen', at(16, 16), at(16, 17)),
      ev('Ausflug', '2026-12-16', '2026-12-17', [], true),
    ];
    const rows = (h: number, m: number) => boardPlan(list, new Date(2026, 11, 16, h, m)).today.rows;
    expect(rows(0, 30).map((r) => [r.label, r.e.title])).toEqual([
      ['ganztägig', 'Ausflug'],
      ['22:00', 'Nachtdienst'],
      ['16:00', 'Schwimmen'],
    ]);
    expect(nextUp(rows(0, 30), new Date(2026, 11, 16, 0, 30))).toEqual({ id: 'Nachtdienst', text: 'läuft' });
    expect(rows(6, 0).map((r) => r.e.title)).toEqual(['Ausflug', 'Schwimmen']);
  });
});

describe('boardBudget', () => {
  it('Wand-iPad 6 Zeilen, höhere Fenster mehr, niedrige weniger – mit Grenzen', () => {
    expect([400, 700, 748, 779, 820, 1024, 1366].map(boardBudget)).toEqual([3, 5, 6, 6, 7, 10, 10]);
  });
});

describe('boardRoomy', () => {
  const day = (rows: number, more = 0) => ({ day: now, rows: Array(rows).fill({}), more, past: 0 });
  it('größer nur, wenn alles dasteht und das Fenster hoch genug ist', () => {
    expect(boardRoomy({ today: day(2), tomorrow: day(2) }, 748)).toBe(true);
    expect(boardRoomy({ today: day(3), tomorrow: day(2) }, 748)).toBe(false);
    expect(boardRoomy({ today: day(3, 2), tomorrow: day(1) }, 748)).toBe(false); // „und 2 weitere“ braucht selbst Platz
    expect(boardRoomy({ today: day(2), tomorrow: day(1) }, 670)).toBe(false);
  });
});

describe('nextUp', () => {
  const rows = (...e: CalendarEvent[]) => e.map((x) => ({ label: x.allDay ? 'ganztägig' : 'x', e: x }));
  it('der erste Termin mit Uhrzeit: „läuft“ oder wie lange noch', () => {
    const allDay = ev('Ausflug', '2026-12-16', '2026-12-17', [], true);
    expect(nextUp(rows(allDay, ev('Büro', at(16, 9), at(16, 10)), ev('Sport', at(16, 12), at(16, 13))), now)).toEqual({
      id: 'Büro',
      text: 'läuft',
    });
    expect(nextUp(rows(allDay, ev('Sport', at(16, 10), at(16, 11))), now)).toEqual({ id: 'Sport', text: 'in 30 Min' });
    expect(nextUp(rows(allDay), now)).toBeNull();
  });
});

describe('isPast', () => {
  it('nur beendete Termine mit Uhrzeit', () => {
    expect(isPast(ev('a', at(16, 8), at(16, 9)), now)).toBe(true);
    expect(isPast(ev('b', at(16, 9), at(16, 10)), now)).toBe(false);
    expect(isPast(ev('c', '2026-12-15', '2026-12-16', [], true), now)).toBe(false);
  });
});
