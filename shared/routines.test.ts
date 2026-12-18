import { describe, expect, it } from 'vitest';
import {
  activeRoutines,
  DEFAULT_ROUTINES,
  hhmm,
  inWindow,
  MAX_ROUTINES,
  newRoutine,
  normalizeRoutines,
  routineDayOffset,
  routineDue,
  routineOf,
  routinesLater,
  routineWindow,
  routineDay,
  untilChoices,
} from './routines';
import { slotOf } from './kidday';
import { DEFAULT_SETTINGS, mergeSettings, normalizeSettings } from './settings';

const R = DEFAULT_ROUTINES; // Morgenroutine 05:00 bis 12:00, Abendroutine ab 18:00

describe('Routinen', () => {
  it('jede Routine nur in ihrem Zeitfenster: Morgenroutine 05:00–11:59, Abendroutine 18:00–04:59', () => {
    const evening = { routine: 'evening' },
      morning = { routine: 'morning' };
    for (const [time, m, e] of [
      ['04:59', false, true],
      ['05:00', true, false],
      ['11:59', true, false],
      ['12:00', false, false],
      ['17:59', false, false],
      ['18:00', false, true],
      ['23:59', false, true],
      ['00:00', false, true],
    ] as const) {
      expect([time, routineDue(morning, R, time), routineDue(evening, R, time)]).toEqual([time, m, e]);
    }
    expect(routineDue({ routine: null }, R, '00:00')).toBe(true);
    expect(routineDue({}, R, '12:00')).toBe(true);
  });

  it('Fenster: bis zur nächsten Uhrzeit, ohne andere Uhrzeit bis Mitternacht; Routine ohne Uhrzeit oder gelöschte: immer', () => {
    const three = [...R, { id: 'noon', name: 'Mittag', from: '12:00' }];
    expect(routineWindow(three[0]!, three)).toEqual({ from: '05:00', end: '12:00' });
    expect(routineWindow(three[1]!, three)).toEqual({ from: '18:00', end: '05:00' });
    expect(routineWindow(R[1]!, [R[1]!])).toEqual({ from: '18:00', end: '24:00' });
    expect(routineDue({ routine: 'evening' }, [R[1]!], '17:00')).toBe(false);
    expect(routineDue({ routine: 'evening' }, [R[1]!], '23:00')).toBe(true);
    expect(routineDue({ routine: 'x' }, [{ id: 'x', name: 'Mittag', from: null }], '00:00')).toBe(true);
    expect(routineDue({ routine: 'weg' }, R, '00:00')).toBe(true);
    expect(routineOf({ routine: 'weg' }, R)).toBeUndefined();
    expect(inWindow('10:00', { from: '18:00', end: '05:00' })).toBe(false);
  });

  it('eigenes Ende kürzt das Fenster, verlängert es aber nie über die nächste Routine', () => {
    const m = (until: string | null) => ({ id: 'morning', name: 'Morgenroutine', from: '05:00', until });
    const ev = R[1]!;
    expect(routineWindow(m('09:00'), [m('09:00'), ev])).toEqual({ from: '05:00', end: '09:00' });
    expect(routineWindow(m(null), [m(null), ev])).toEqual({ from: '05:00', end: '18:00' }); // ohne Ende wie bisher
    expect(routineWindow(m('20:00'), [m('20:00'), ev])).toEqual({ from: '05:00', end: '18:00' }); // nach der Abendroutine: zählt nicht
    expect(routineWindow(m('05:00'), [m('05:00'), ev])).toEqual({ from: '05:00', end: '18:00' }); // Ende = Beginn: zählt nicht
    // Abendroutine über Mitternacht bis 21:30
    const e2 = { ...ev, until: '21:30' };
    expect(routineDue({ routine: 'evening' }, [m(null), e2], '21:00')).toBe(true);
    expect(routineDue({ routine: 'evening' }, [m(null), e2], '22:00')).toBe(false);
    // Nach dem Ende nicht „gerade dran“, aber auch kein Abhaken nötig: Tag der Aufgabe bleibt an „ab“ gebunden
    expect(routineDayOffset({ routine: 'morning' }, R)).toBe(5 * 60);
    // Auswahl „bis“: halbstündlich bis zum Beginn der nächsten Routine, zuletzt „kein Ende“ mit dessen Uhrzeit
    const morning = untilChoices({ id: 'morning', name: 'M', from: '05:00', until: '12:00' }, R);
    expect([morning[0], morning.at(-2), morning.at(-1)]).toEqual([
      { value: '05:30', label: '05:30' },
      { value: '17:30', label: '17:30' },
      { value: '', label: '18:00' },
    ]);
    const evening = untilChoices(R[1]!, R).map((o) => o.label);
    expect([evening[0], evening.at(-1), evening.length]).toEqual(['18:30', '05:00', 22]); // über Mitternacht
    expect(
      untilChoices({ id: 'x', name: 'X', from: '20:15', until: '21:10' }, [{ id: 'x', name: 'X', from: '20:15' }]).map((o) => o.value),
    ).toEqual(['20:30', '21:00', '21:10', '21:30', '22:00', '22:30', '23:00', '23:30', '']); // eigenes Ende bleibt, ohne andere Routine bis 00:00
    expect(untilChoices({ id: 'x', name: 'X', from: null }, R)).toEqual([]);
  });

  it('Tag einer Routine beginnt zu ihrer Uhrzeit; wechselnde Routine erkennbar', () => {
    expect(routineDayOffset({ routine: 'evening' }, R)).toBe(18 * 60);
    expect(routineDayOffset({ routine: null }, R)).toBe(0);
    expect(activeRoutines(R, '06:00')).toBe('morning');
    expect(activeRoutines(R, '19:00')).toBe('evening');
  });

  it('zählt, was gerade nicht sichtbar ist', () => {
    const todos = [{ routine: 'evening' }, { routine: 'evening' }, { routine: 'morning' }, { routine: null }];
    expect(routinesLater(todos, R, '10:00')).toEqual([{ routine: R[1], count: 2 }]);
    expect(routinesLater(todos, R, '19:00')).toEqual([{ routine: R[0], count: 1 }]);
  });

  it('prüft Eingaben: Name Pflicht, id eindeutig, Uhrzeit gültig, höchstens sechs', () => {
    expect(normalizeRoutines('x')).toBeUndefined();
    expect(
      normalizeRoutines([
        { id: 'a', name: ' Mittag ', from: '25:00' },
        { id: 'a', name: 'doppelt' },
        { id: 'b', name: '' },
        { id: 'B!', name: 'x' },
        null,
      ]),
    ).toEqual([{ id: 'a', name: 'Mittag', from: null }]);
    // Ende nur mit Beginn und nur als Uhrzeit
    expect(
      normalizeRoutines([
        { id: 'a', name: 'A', from: '06:00', until: '08:30' },
        { id: 'b', name: 'B', from: null, until: '08:30' },
        { id: 'c', name: 'C', from: '06:00', until: 'x' },
      ])!.map((r) => r.until),
    ).toEqual(['08:30', undefined, undefined]);
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `r${i}`, name: `R${i}`, from: '07:30' }));
    expect(normalizeRoutines(many)).toHaveLength(MAX_ROUTINES);
    expect(newRoutine(R)).toMatchObject({ id: expect.stringMatching(/^r-[0-9a-f]{10}$/), name: 'Routine 3', from: null });
    expect(normalizeRoutines([newRoutine(R)])).toHaveLength(1); // id besteht die Prüfung
    // Gelöschte Routine: die nächste neue bekommt nie deren id (sonst hingen alte Aufgaben an ihr)
    const a = newRoutine(R),
      b = newRoutine([...R, a]);
    expect(b.id).not.toBe(a.id);
    expect(newRoutine([...R, a]).id).not.toBe(newRoutine([...R, a]).id);
  });

  it('Einstellungen: Morgen- und Abendroutine als Start, ändern und alte Dateien behalten sie', () => {
    expect(DEFAULT_SETTINGS.todos.routines.map((r) => r.from)).toEqual(['05:00', '18:00']);
    expect(normalizeSettings({ todos: { keepDoneDays: 9 } }).todos.routines).toEqual(R);
    const s = mergeSettings(DEFAULT_SETTINGS, { todos: { routines: [{ id: 'morning', name: 'Früh', from: '06:15' }] } });
    expect(s.todos.routines).toEqual([{ id: 'morning', name: 'Früh', from: '06:15' }]);
    expect(mergeSettings(s, { todos: { kidDay: false } }).todos.routines).toEqual(s.todos.routines); // anderes ändern lässt sie in Ruhe
    expect(mergeSettings(s, { todos: { routines: [] } }).todos.routines).toEqual([]); // alle gelöscht
  });

  it('„Mein Tag“: ohne Erinnerung ordnet die Uhrzeit der Routine ein', () => {
    expect(slotOf({ remind: null, routine: 'morning' }, R)).toBe('Morgens');
    expect(slotOf({ remind: null, routine: 'evening' }, R)).toBe('Abends');
    expect(slotOf({ remind: { time: '12:00' }, routine: 'evening' }, R)).toBe('Mittags'); // Erinnerung geht vor
    expect(slotOf({ remind: null, routine: 'evening' })).toBe('Heute');
  });

  it('hhmm', () => {
    expect(hhmm(new Date(2026, 11, 7, 5, 3))).toBe('05:03');
  });

  it('routineDay: Abendroutine nach Mitternacht gehört noch zum Vortag, ohne Routine zählt Mitternacht', () => {
    const day = 'UTC'; // Ortszeit = UTC
    const t = Date.parse('2026-12-08T00:30:00Z');
    expect(routineDay({ routine: 'evening' }, R, t, day)).toBe('2026-12-07');
    expect(routineDay({ routine: 'evening' }, R, Date.parse('2026-12-08T18:00:00Z'), day)).toBe('2026-12-08');
    expect(routineDay({ routine: 'morning' }, R, Date.parse('2026-12-08T06:00:00Z'), day)).toBe('2026-12-08');
    expect(routineDay({ routine: null }, R, t, day)).toBe('2026-12-08');
    // Zeitumstellung (Berlin, 28.03.2027): Abendroutine ab 18:00 – um 18:30 Sommerzeit ist schon ihr neuer Tag
    expect(routineDay({ routine: 'evening' }, R, Date.parse('2027-03-28T16:30:00Z'), 'Europe/Berlin')).toBe('2027-03-28');
    expect(routineDay({ routine: 'evening' }, R, Date.parse('2027-03-28T15:30:00Z'), 'Europe/Berlin')).toBe('2027-03-27'); // 17:30
    // … und im Oktober (31.10.2027): 17:30 Winterzeit gehört noch zum Vortag
    expect(routineDay({ routine: 'evening' }, R, Date.parse('2027-10-31T16:30:00Z'), 'Europe/Berlin')).toBe('2027-10-30');
  });
});
