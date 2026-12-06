import { describe, expect, it } from 'vitest';
import { missedWindow, parsePmsetSleep, sleepProblems } from './sleep';

const pmset = `System-wide power settings:
Currently in use:
 standby              0
 Sleep On Power Button 1
 hibernatefile        /var/vm/sleepimage
 displaysleep         10
 sleep                1 (sleep prevented by powerd)
 powernap             1`;

describe('Ruhezustand des Kompass-Rechners', () => {
  it('liest die Minuten bis zum Ruhezustand aus pmset (nicht „displaysleep“)', () => {
    expect(parsePmsetSleep(pmset)).toBe(1);
    expect(parsePmsetSleep(' sleep                0')).toBe(0);
    expect(parsePmsetSleep('nichts')).toBeNull();
  });
  it('Pause: erst wenn Erinnerungen älter als 15 Min. ausfielen; höchstens 3 Tage zurück', () => {
    const now = Date.parse('2026-12-07T08:00:00Z');
    expect(missedWindow(now - 5 * 60_000, now)).toBeNull();
    expect(missedWindow(now - 60 * 60_000, now)).toEqual({ from: now - 60 * 60_000, to: now - 15 * 60_000 });
    expect(missedWindow(now - 10 * 86_400_000, now)!.from).toBe(now - 3 * 86_400_000);
  });
  it('Hinweise nur mit Geräten für Erinnerungen; verpasste nur 3 Tage lang; Ruhezustand „nie“ ist kein Problem', () => {
    const now = Date.parse('2026-12-07T08:00:00Z');
    const pause = { from: '2026-12-06T21:10:00Z', to: '2026-12-07T06:30:00Z', missed: 2 };
    expect(sleepProblems({ sleepMinutes: 10, pause, devices: 0 }, now)).toEqual([]);
    const p = sleepProblems({ sleepMinutes: 10, pause, devices: 1 }, now);
    expect(p.map((x) => x.title)).toEqual(['2 Erinnerungen verpasst', 'Kompass-Rechner schläft nach 10 Min. ein']);
    expect(p[0]!.detail).toBe('Der Kompass-Rechner war von So., 6.12., 22:10 bis Mo., 7.12., 07:30 nicht wach.');
    expect(sleepProblems({ sleepMinutes: 0, pause: { ...pause, missed: 0 }, devices: 1 }, now)).toEqual([]);
    expect(sleepProblems({ sleepMinutes: null, pause, devices: 1 }, now + 4 * 86_400_000)).toEqual([]);
  });
});
