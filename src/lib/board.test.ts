import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../shared/types';
import { startsIn } from './start';
import { barRows, boardBudget, boardPlan, boardRoomy, greeting, isPast, nextUp, type BoardDay } from './board';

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
  it('Heute und Morgen, Späteres nur als „Danach“', () => {
    const p = boardPlan(
      [ev('Schwimmen', at(16, 16), at(16, 17)), ev('Ausflug', '2026-12-16', '2026-12-17', [], true), ev('Zahnarzt', at(19, 9), at(19, 10))],
      now,
    );
    expect(p.today.rows.map((r) => r.label)).toEqual(['16:00']);
    expect(p.today.bars.map((e) => e.title)).toEqual(['Ausflug']); // Ganztägiges steht als Schild daneben
    expect([p.tomorrow.day.getDate(), p.tomorrow.rows.length]).toEqual([17, 0]);
    expect([p.later?.day.getDate(), p.later?.first.e.title]).toEqual([19, 'Zahnarzt']);
  });
  it('Vergangenes steht nicht mehr da (nur als Zahl); zu voll ⇒ der Rest in einer Zeile, Morgen behält zwei Zeilen', () => {
    const today = [7, 8, 10, 11, 12, 13, 14, 15, 16].map((h) => ev(`h${h}`, at(16, h), at(16, h, 30)));
    const tomorrow = [9, 10, 11].map((h) => ev(`m${h}`, at(17, h), at(17, h, 30)));
    const p = boardPlan([...today, ...tomorrow], now, 7);
    // h7 und h8 sind vorbei; von den übrigen 7 passen 5
    expect(p.today.rows.map((r) => r.e.title)).toEqual(['h10', 'h11', 'h12', 'h13', 'h14']);
    expect([p.today.past, ...p.today.hidden.map((r) => r.e.title)]).toEqual([2, 'h15', 'h16']);
    expect([p.tomorrow.rows.length, p.tomorrow.hidden.length]).toEqual([1, 2]); // zwei „+2 …“-Zeilen: Morgen gibt eine Zeile ab
    expect(p.later).toBeNull();
  });
  it('„Danach“ ist neu: was heute oder morgen schon läuft, zählt nicht noch einmal', () => {
    const trip = ev('Ferienlager', '2026-12-16', '2026-12-20', [], true);
    expect(boardPlan([trip, ev('Zahnarzt', at(19, 9), at(19, 10))], now).later?.first.e.title).toBe('Zahnarzt');
    expect(boardPlan([trip], now).later).toBeNull();
  });
  it('Ganztägiges kostet keine Zeile; Mehrtägiges steht nur neben Heute, nicht noch einmal neben Morgen', () => {
    const trip = ev('Dienstreise', '2026-12-16', '2026-12-20', [], true);
    const today = [11, 12, 13, 14].map((h) => ev(`h${h}`, at(16, h), at(16, h, 30)));
    const p = boardPlan([trip, ...today, ev('Feier', '2026-12-17', '2026-12-18', [], true), ev('m9', at(17, 9), at(17, 10))], now, 6);
    expect([p.today.rows.length, p.today.hidden.length, p.tomorrow.rows.length]).toEqual([4, 0, 1]);
    expect([p.today.bars, p.tomorrow.bars].map((l) => l.map((e) => e.title))).toEqual([['Dienstreise'], ['Feier']]);
  });
  it('der nächste Termin bleibt auch im niedrigsten Fenster stehen', () => {
    const list = [11, 12, 13].map((h) => ev(`h${h}`, at(16, h), at(16, h, 30)));
    const p = boardPlan([...list, ev('X', at(17, 9), at(17, 10)), ev('Y', at(17, 11), at(17, 12))], now, 3);
    expect(p.today.rows.map((r) => r.e.title)).toEqual(['h11']);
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
      ['22:00', 'Nachtdienst'],
      ['16:00', 'Schwimmen'],
    ]);
    expect(nextUp(rows(0, 30), new Date(2026, 11, 16, 0, 30))).toEqual({
      up: { id: 'Nachtdienst', text: 'läuft', soon: false },
      then: { id: 'Schwimmen', text: startsIn(at(16, 16), new Date(2026, 11, 16, 0, 30)), soon: false },
    });
    expect(rows(6, 0).map((r) => r.e.title)).toEqual(['Schwimmen']);
  });
});

describe('boardBudget', () => {
  it('Wand-iPad 6 Zeilen, höhere Fenster mehr, niedrige weniger – mit Grenzen', () => {
    expect([400, 700, 748, 779, 820, 1024, 1366].map(boardBudget)).toEqual([3, 5, 6, 6, 7, 10, 10]);
  });
});

describe('boardRoomy', () => {
  const day = (rows: number, more = 0) => ({ day: now, rows: Array(rows).fill({}), hidden: Array(more).fill({}), bars: [], past: 0 });
  it('größer nur, wenn alles dasteht und das Fenster hoch genug ist', () => {
    expect(boardRoomy({ today: day(2), tomorrow: day(2) }, 748)).toBe(true);
    expect(boardRoomy({ today: day(3), tomorrow: day(2) }, 748)).toBe(false);
    expect(boardRoomy({ today: day(3, 2), tomorrow: day(1) }, 748)).toBe(false); // „+2 …“ braucht selbst Platz
    expect(boardRoomy({ today: day(2), tomorrow: day(1) }, 748, 2)).toBe(false); // Ganztägiges in eigenen Zeilen auch
    expect(boardRoomy({ today: day(2), tomorrow: day(1) }, 670)).toBe(false);
  });
});

describe('barRows', () => {
  const day = (rows: number, titles: string[] = [], more = 0) =>
    ({
      day: now,
      rows: Array(rows).fill({}),
      hidden: Array(more).fill({}),
      bars: titles.map((title) => ({ title })),
      past: 0,
    }) as unknown as BoardDay;
  it('eigene Zeilen, sobald Schilder abgeschnitten würden und genug frei ist; Heute zuerst', () => {
    expect(barRows({ today: day(1, ['Urlaub', 'Ferien', 'Besuch']), tomorrow: day(1) }, 6)).toEqual({ today: true, tomorrow: false });
    expect(barRows({ today: day(2, ['Urlaub an der Ostsee mit Oma']), tomorrow: day(2, ['Ferien', 'Besuch']) }, 6)).toEqual({
      today: true,
      tomorrow: false,
    });
    expect(barRows({ today: day(1, ['Ferien', 'Besuch']), tomorrow: day(1, ['A', 'B']) }, 6)).toEqual({ today: true, tomorrow: true });
  });
  it('ein kurzes Schild oder ein voller Tag: neben der Überschrift', () => {
    expect(barRows({ today: day(1, ['Ferien']), tomorrow: day(1) }, 6).today).toBe(false);
    expect(barRows({ today: day(3, ['Ferien', 'Besuch']), tomorrow: day(2) }, 6).today).toBe(false);
    expect(barRows({ today: day(0, ['A', 'B', 'C']), tomorrow: day(2, [], 1) }, 6).today).toBe(false); // „Heute steht nichts mehr an“ braucht eine Zeile
  });
});

describe('nextUp', () => {
  const rows = (...e: CalendarEvent[]) => e.map((x) => ({ label: 'x', e: x }));
  it('läuft einer, steht er groß da und der nächste bekommt den Hinweis; Rot nur in der letzten Stunde', () => {
    const buero = ev('Büro', at(16, 9), at(16, 13));
    expect(nextUp(rows(buero, ev('Arzt', at(16, 10), at(16, 11)), ev('Sport', at(16, 12), at(16, 13))), now)).toEqual({
      up: { id: 'Büro', text: 'läuft', soon: false },
      then: { id: 'Arzt', text: 'in 30 Min', soon: true },
    });
    expect(nextUp(rows(ev('Sport', at(16, 10, 30), at(16, 11))), now).up?.soon).toBe(true);
    expect(nextUp(rows(ev('Sport', at(16, 10, 31), at(16, 11))), now)).toMatchObject({ up: { soon: false }, then: null });
    expect(nextUp([], now)).toEqual({ up: null, then: null });
  });
});

describe('isPast', () => {
  it('nur beendete Termine mit Uhrzeit', () => {
    expect(isPast(ev('a', at(16, 8), at(16, 9)), now)).toBe(true);
    expect(isPast(ev('b', at(16, 9), at(16, 10)), now)).toBe(false);
    expect(isPast(ev('c', '2026-12-15', '2026-12-16', [], true), now)).toBe(false);
  });
});
