import { describe, expect, it } from 'vitest';
import { emptyWeek, groupWeek, openStatus, parseWeek, statusText, type Week } from './contactHours';

// Freitag, 11.12.2026 (Ortszeit)
const fri = (h: number, m = 0) => new Date(2026, 11, 11, h, m);
const week = (): Week => {
  const w = emptyWeek();
  for (const i of [0, 1, 3])
    w[i]!.slots = [
      ['08:00', '12:00'],
      ['14:00', '18:00'],
    ];
  w[2]!.slots = [['14:00', '17:30']];
  w[4]! = { slots: [['08:00', '11:30']], note: 'nur Termin' };
  return w;
};

describe('Sprechzeiten', () => {
  it('Stand: offen bis, ab … offen, geschlossen; Ende des Fensters zählt als geschlossen', () => {
    expect(openStatus(week(), fri(9, 12))).toEqual({ kind: 'open', until: '11:30', appt: true }); // Freitag „nur Termin“
    expect(openStatus(week(), fri(7, 59))).toEqual({ kind: 'later', from: '8:00', appt: true });
    expect(openStatus(week(), fri(11, 30))).toEqual({ kind: 'closed' });
    const mon = new Date(2026, 11, 7, 12, 30);
    expect(openStatus(week(), mon)).toEqual({ kind: 'later', from: '14:00' });
    expect(openStatus(week(), new Date(2026, 11, 13, 10))).toEqual({ kind: 'closed' }); // Sonntag
    expect(statusText({ kind: 'open', until: '11:30' })).toBe('bis 11:30 offen');
    expect(statusText({ kind: 'closed' })).toBe('geschlossen');
  });
  it('„nur Termin“ am heutigen Tag steht beim Stand – „offen“ allein hieße, man kann einfach hingehen', () => {
    expect(statusText(openStatus(week(), fri(9))!)).toBe('bis 11:30 · nur Termin');
    expect(statusText(openStatus(week(), fri(7))!)).toBe('ab 8:00 · nur Termin');
    expect(statusText(openStatus(week(), new Date(2026, 11, 10, 9))!)).toBe('bis 12:00 offen'); // Donnerstag ohne Zusatz
  });
  it('ohne Zeiten kein Stand (auch wenn nur ein Zusatz eingetragen ist)', () => {
    expect(openStatus([], fri(9))).toBeNull();
    const w = emptyWeek();
    w[0]!.note = 'nach Vereinbarung';
    expect(openStatus(w, fri(9))).toBeNull();
  });
  it('Wochenende: immer geschlossen, Sa/So-Zeiten zählen nicht; nur Sa/So eingetragen ⇒ kein Stand', () => {
    const w = week();
    w[5]!.slots = [['09:00', '12:00']];
    w[6]!.slots = [['09:00', '12:00']];
    expect(openStatus(w, new Date(2026, 11, 12, 10))).toEqual({ kind: 'closed' }); // Samstag 10:00
    expect(openStatus(w, new Date(2026, 11, 13, 8))).toEqual({ kind: 'closed' }); // Sonntag 8:00
    const onlyWeekend = emptyWeek();
    onlyWeekend[5]!.slots = [['09:00', '12:00']];
    expect(openStatus(onlyWeekend, new Date(2026, 11, 12, 10))).toBeNull();
    expect(groupWeek(w).map((g) => g.label)).toEqual(['Mo, Di', 'Mi', 'Do', 'Fr']);
  });
  it('gleiche Tage zusammenfassen, leere Tage weglassen', () => {
    const w = emptyWeek();
    for (let i = 0; i < 5; i++) w[i]!.slots = [['12:15', '13:00']];
    expect(groupWeek(w)).toEqual([{ label: 'Mo–Fr', text: '12:15–13:00' }]);
    expect(groupWeek(week())).toEqual([
      { label: 'Mo, Di', text: '8:00–12:00 & 14:00–18:00' },
      { label: 'Mi', text: '14:00–17:30' },
      { label: 'Do', text: '8:00–12:00 & 14:00–18:00' },
      { label: 'Fr', text: '8:00–11:30 · nur Termin' },
    ]);
  });
  it('Eingabe prüfen: 7 Tage, gültige Uhrzeiten, Beginn vor Ende, höchstens zwei Fenster; sortiert; leer ⇒ []', () => {
    expect(parseWeek(undefined, 'X')).toEqual([]);
    expect(parseWeek(emptyWeek(), 'X')).toEqual([]);
    const w = emptyWeek();
    w[0]!.slots = [
      ['14:00', '18:00'],
      ['08:00', '12:00'],
    ];
    w[1]!.note = ' nur\nTermin\u202e ';
    const r = parseWeek(w, 'X') as Week;
    expect(r[0]!.slots).toEqual([
      ['08:00', '12:00'],
      ['14:00', '18:00'],
    ]);
    expect(r[1]!.note).toBe('nur Termin');
    expect(parseWeek([1, 2, 3], 'Sprechzeiten')).toMatch(/Sprechzeiten: ungültig/);
    const bad = (slots: unknown) => {
      const x = emptyWeek() as unknown as { slots: unknown }[];
      x[2]!.slots = slots;
      return parseWeek(x, 'X');
    };
    expect(bad([['8:00', '12:00']])).toMatch(/Uhrzeit ungültig \(Mi\)/);
    expect(bad([['24:00', '25:00']])).toMatch(/Uhrzeit/);
    expect(bad([['12:00', '08:00']])).toMatch(/Beginn/);
    expect(
      bad([
        ['08:00', '09:00'],
        ['10:00', '11:00'],
        ['12:00', '13:00'],
      ]),
    ).toMatch(/höchstens 2/);
    expect(bad('x')).toEqual([]); // kein Feld ⇒ kein Fenster
  });
});

describe('überschneidende Zeiten', () => {
  it('zwei Fenster am selben Tag dürfen sich nicht überschneiden; direkt anschließend ist erlaubt', () => {
    const w = (slots: [string, string][]) => [{ slots, note: '' }, ...Array.from({ length: 6 }, () => ({ slots: [], note: '' }))];
    expect(
      parseWeek(
        w([
          ['08:00', '12:00'],
          ['11:00', '13:00'],
        ]),
        'Sprechzeiten',
      ),
    ).toMatch(/überschneiden.*Mo/);
    expect(
      parseWeek(
        w([
          ['14:00', '18:00'],
          ['08:00', '14:30'],
        ]),
        'Sprechzeiten',
      ),
    ).toMatch(/überschneiden/);
    expect(
      typeof parseWeek(
        w([
          ['08:00', '12:00'],
          ['12:00', '13:00'],
        ]),
        'Sprechzeiten',
      ),
    ).toBe('object');
  });
});
