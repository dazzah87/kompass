import { describe, expect, it } from 'vitest';
import { isOver, isRunning, leftText, nowAndNext, pastLast, progress, soonText } from './nowNext';

const at = (h: number, m = 0, day = 5) => new Date(2026, 11, day, h, m).toISOString();
const ev = (id: string, s: string, e: string, allDay = false) => ({ id, start: s, end: e, allDay });
const now = new Date(2026, 11, 5, 12, 0);

describe('Jetzt & gleich', () => {
  const list = [
    ev('später', at(19, 30), at(22)),
    ev('läuft', at(11), at(13)),
    ev('vorbei', at(9), at(10)),
    ev('gleich', at(15), at(17)),
    ev('endet-jetzt', at(11), at(12)),
    ev('ganztags', '2026-12-05', '2026-12-06', true),
    ev('reise', at(8, 0, 4), at(18, 0, 6)), // Mi 8:00 – Fr 18:00: steht in der Leiste, nicht als „Jetzt“
    ev('morgen', at(9, 0, 6), at(10, 0, 6)),
  ];
  it('läuft gerade: begonnen und noch nicht zu Ende; danach der Rest des Tages, sortiert', () => {
    const r = nowAndNext(list, now);
    expect(r.running.map((e) => e.id)).toEqual(['läuft']);
    expect(r.next.map((e) => e.id)).toEqual(['gleich', 'später']);
  });
  it('Kürzen: Vorbeies rückt ans Ende, der Rest bleibt in seiner Reihenfolge', () => {
    const day = [
      ev('früh', at(8), at(9)),
      ev('läuft', at(11), at(13)),
      ev('ganztags', '2026-12-05', '2026-12-06', true),
      ev('spät', at(18), at(19)),
    ];
    expect(pastLast(day, now).map((e) => e.id)).toEqual(['läuft', 'ganztags', 'spät', 'früh']);
  });
  it('höchstens max Termine unter „Gleich“', () => {
    expect(nowAndNext(list, now, 1).next.map((e) => e.id)).toEqual(['gleich']);
  });
  it('Restzeit und Abstand in Worten', () => {
    expect(leftText(ev('a', at(11), at(14)), now)).toBe('noch 2 Std.');
    expect(leftText(ev('a', at(11), at(13, 20)), now)).toBe('noch 1 Std. 20 Min.');
    expect(leftText(ev('a', at(11), at(12, 25)), now)).toBe('noch 25 Min.');
    expect(soonText(ev('a', at(12, 5), at(13)), now)).toBe('in 5 Min.');
    expect(soonText(ev('a', at(14, 10), at(15)), now)).toBe('in 2 Std. 10 Min.');
    expect(soonText(ev('a', at(17, 30), at(18)), now)).toBe('in 5½ Std.');
    expect(soonText(ev('a', at(19, 10), at(20)), now)).toBe('in 7 Std.');
  });
  it('Fortschritt eines laufenden Termins für den Balken', () => {
    expect(progress(ev('a', at(11), at(13)), now)).toBe(0.5);
    expect(progress(ev('a', at(12), at(13)), now)).toBe(0);
    expect(progress(ev('a', at(9), at(10)), now)).toBe(1);
    expect(progress(ev('a', at(12), at(12)), now)).toBe(1);
  });
});

describe('isRunning (Woche: laufender Termin hervorgehoben)', () => {
  it('nur zwischen Beginn und Ende, Ende selbst zählt nicht mehr', () => {
    expect(isRunning(ev('a', at(11), at(13)), now)).toBe(true);
    expect(isRunning(ev('a', at(12), at(13)), now)).toBe(true);
    expect(isRunning(ev('a', at(11), at(12)), now)).toBe(false);
    expect(isRunning(ev('a', at(13), at(14)), now)).toBe(false);
  });
  it('ganztägige Termine laufen nie', () => {
    expect(isRunning(ev('a', '2026-12-05', '2026-12-06', true), now)).toBe(false);
  });
});

describe('isOver (iPhone-Liste: Vergangenes abblenden)', () => {
  it('erst ab dem Ende, laufende und spätere nicht', () => {
    expect(isOver(ev('a', at(9), at(10)), now)).toBe(true);
    expect(isOver(ev('a', at(11), at(12)), now)).toBe(true);
    expect(isOver(ev('a', at(11), at(13)), now)).toBe(false);
    expect(isOver(ev('a', at(13), at(14)), now)).toBe(false);
  });
  it('ganztägige nie (stehen bis Tagesende)', () => {
    expect(isOver(ev('a', '2026-12-04', '2026-12-05', true), now)).toBe(false);
  });
});
