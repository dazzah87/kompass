import { describe, expect, it } from 'vitest';
import { asEvent, type LooseEvent } from '../../shared/testEvent';
import type { CalendarEvent } from '../../shared/types';
import {
  durationMinutes,
  formToInput,
  initialForm,
  isMultiDay,
  moreSummary,
  moveStartDate,
  moveStartTime,
  withDuration,
} from './eventForm';

const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const ev = (p: Partial<LooseEvent>): CalendarEvent =>
  asEvent({ id: 'e', title: 'Reise', start: '', end: '', allDay: false, memberIds: [], origin: 'local', calendarId: null, ...p });

describe('Termin-Formular', () => {
  it('behält bei mehrtägigen Terminen das Enddatum (Bugfix)', () => {
    const src = ev({ start: local(2026, 12, 4, 18), end: local(2026, 12, 6, 14) });
    const f = initialForm(src, null);
    expect([f.date, f.from, f.endDate, f.to]).toEqual(['2026-12-04', '18:00', '2026-12-06', '14:00']);
    const out = formToInput(f);
    expect(out).toMatchObject({ start: src.start, end: src.end });
  });

  it('versteht 22:00 – 01:00 am selben Tag als über Mitternacht', () => {
    const f = { ...initialForm(ev({ start: local(2026, 12, 4, 22), end: local(2026, 12, 4, 23) }), null), to: '01:00' };
    expect(formToInput(f)).toMatchObject({ end: local(2026, 12, 5, 1) });
  });

  it('meldet Ende vor Beginn über mehrere Tage als Fehler', () => {
    const f = { ...initialForm(ev({ start: local(2026, 12, 4, 10), end: local(2026, 12, 4, 11) }), null), endDate: '2026-12-03' };
    expect(formToInput(f)).toBe('Das Ende muss nach dem Beginn liegen');
  });

  it('gleiche Uhrzeit für Beginn und Ende ist ein Fehler, keine 24 Stunden', () => {
    const f = { ...initialForm(ev({ start: local(2026, 12, 4, 10), end: local(2026, 12, 4, 11) }), null), to: '10:00' };
    expect(formToInput(f)).toBe('Das Ende muss nach dem Beginn liegen');
  });

  it('leeres Datum oder leere Uhrzeit: Hinweis statt Absturz', () => {
    const f = initialForm(ev({ start: local(2026, 12, 4, 10), end: local(2026, 12, 4, 11) }), null);
    expect(formToInput({ ...f, from: '' })).toBe('Bitte eine Uhrzeit angeben');
    expect(formToInput({ ...f, date: '' })).toBe('Bitte ein Datum angeben');
    expect(formToInput({ ...f, allDay: true, endDate: '' })).toBe('Bitte ein Datum angeben');
  });

  it('ganztägig: Ende exklusiv', () => {
    const f = initialForm(ev({ allDay: true, start: '2026-12-24', end: '2026-12-27' }), null);
    expect(f.endDate).toBe('2026-12-26');
    expect(formToInput(f)).toMatchObject({ allDay: true, start: '2026-12-24', end: '2026-12-27' });
  });

  it('neuer Termin ohne Uhrzeit startet zur nächsten vollen Stunde', () => {
    const f = initialForm({ start: new Date(2026, 11, 4) }, 'm-1', new Date(2026, 11, 3, 14, 20));
    expect([f.date, f.from, f.to, f.memberIds]).toEqual(['2026-12-04', '15:00', '16:00', ['m-1']]);
  });

  it('Verschieben des Beginns nimmt das Ende mit', () => {
    const f = initialForm(ev({ start: local(2026, 12, 4, 18), end: local(2026, 12, 6, 14) }), null);
    expect(moveStartDate(f, '2026-12-10').endDate).toBe('2026-12-12');
  });

  it('Datumsfeld geleert: Ende bleibt, wird nicht „NaN“', () => {
    const f = initialForm(ev({ start: local(2026, 12, 4, 18), end: local(2026, 12, 6, 14) }), null);
    const g = moveStartDate(f, '');
    expect(g.endDate).toBe('2026-12-06');
    expect(moveStartDate(g, '2026-12-10').endDate).toBe('2026-12-06'); // leer → neues Datum: nichts verrutscht wild
  });

  it('Serie: Formular zeigt die ganze Serie (erstes Vorkommen), nicht das angetippte', () => {
    const series = {
      id: 's',
      title: 'Training',
      start: local(2026, 12, 2, 17),
      end: local(2026, 12, 2, 18),
      allDay: false,
      memberIds: ['m-3'],
      repeat: 'weekly' as const,
      repeatUntil: '2027-03-31',
      skip: [],
      createdBy: null,
      updatedAt: '',
    };
    const occurrence = ev({ id: 's:x', start: local(2026, 12, 16, 17), end: local(2026, 12, 16, 18), local: series });
    const f = initialForm(occurrence, null);
    expect([f.date, f.repeat, f.repeatUntil, f.memberIds]).toEqual(['2026-12-02', 'weekly', '2027-03-31', ['m-3']]);
    expect(formToInput(f)).toMatchObject({ repeat: 'weekly', repeatUntil: '2027-03-31', start: series.start });
  });

  it('Wiederholung: "bis" vor Beginn ist ein Fehler, ohne Wiederholung wird "bis" ignoriert', () => {
    const f = initialForm({ start: new Date(2026, 11, 4, 9) }, null);
    expect(formToInput({ ...f, title: 'x', repeat: 'weekly', repeatUntil: '2026-12-01' })).toMatch(/Wiederholen bis/);
    expect(formToInput({ ...f, title: 'x', repeat: 'none', repeatUntil: '2026-12-01' })).toMatchObject({
      repeat: 'none',
      repeatUntil: null,
    });
  });

  it('Schnellwahl Dauer, auch über Mitternacht', () => {
    const f = { ...initialForm({ start: new Date(2026, 11, 4, 23, 30) }, null), title: 'x' };
    const g = withDuration(f, 60);
    expect([g.endDate, g.to]).toEqual(['2026-12-05', '00:30']);
    expect(durationMinutes(g)).toBe(60);
    expect(durationMinutes({ ...g, allDay: true })).toBeNull();
  });
});

describe('Serie in den Schulferien pausieren', () => {
  it('nur bei Serien; geht beim Bearbeiten nicht verloren', () => {
    const f = {
      ...initialForm({ start: new Date(2027, 2, 24, 16) }, null),
      title: 'Fußball',
      repeat: 'weekly' as const,
      pauseInHolidays: true,
    };
    const v = formToInput(f);
    expect(typeof v !== 'string' && v.pauseInHolidays).toBe(true);
    const once = formToInput({ ...f, repeat: 'none' });
    expect(typeof once !== 'string' && once.pauseInHolidays).toBe(false);
    const local = {
      id: 'x',
      title: 'Fußball',
      start: '2027-03-24T15:00:00.000Z',
      end: '2027-03-24T16:30:00.000Z',
      allDay: false,
      memberIds: [],
      repeat: 'weekly',
      repeatUntil: null,
      skip: [],
      pauseInHolidays: true,
      createdBy: null,
      updatedAt: '',
    } as const;
    expect(
      initialForm({ ...local, origin: 'local', calendarId: null, calendarName: 'Familie', local } as unknown as CalendarEvent, null)
        .pauseInHolidays,
    ).toBe(true);
  });
});

describe('Formular: Beginn verschieben und „Mehr“-Zusammenfassung', () => {
  const base = initialForm({ start: new Date(2026, 2, 10, 14, 0) }, null);
  it('neue Beginn-Uhrzeit behält die Dauer', () => {
    const f = moveStartTime(withDuration(base, 90), '16:15');
    expect([f.from, f.to, f.endDate]).toEqual(['16:15', '17:45', '2026-03-10']);
    const late = moveStartTime(base, '23:30');
    expect([late.to, late.endDate, isMultiDay(late)]).toEqual(['00:30', '2026-03-11', true]);
    expect(moveStartTime(base, '').from).toBe(''); // halb getippt: nichts kaputt machen
    expect(isMultiDay(base)).toBe(false);
  });
  it('fasst Serie, Ort, Notiz und Kalender zusammen', () => {
    const label = (r: string) => (r === 'weekly' ? 'Wöchentlich' : r);
    expect(moreSummary(base, label)).toBe('');
    expect(moreSummary({ ...base, repeat: 'weekly', pauseInHolidays: true, location: ' Halle ', notes: 'x' }, label, 'Google')).toBe(
      'Wöchentlich, nicht in den Ferien · Halle · Notiz · Google',
    );
  });
});

describe('Urlaub eintragen', () => {
  it('Entwurf aus der Urlaubsansicht: ganztägig, „Urlaub“, eine Woche (oder bis zum gewählten Ende), ganze Familie', () => {
    const f = initialForm({ start: new Date(2027, 6, 5), vacation: true }, 'm-1');
    expect(f).toMatchObject({
      title: 'Urlaub',
      allDay: true,
      date: '2027-07-05',
      endDate: '2027-07-11',
      vacation: true,
      memberIds: ['m-1'],
    });
    expect(initialForm({ start: new Date(2027, 6, 5), vacation: true }, null).memberIds).toEqual([]); // ohne eigene Person: Familie
    expect(initialForm({ start: new Date(2027, 6, 5), end: new Date(2027, 6, 9), vacation: true }, null).endDate).toBe('2027-07-09');
    const v = formToInput(f);
    expect(v).toMatchObject({ allDay: true, start: '2027-07-05', end: '2027-07-12', vacation: true });
    expect(moreSummary(f, () => '')).toBe('Urlaub');
  });
  it('normaler Termin: kein Urlaub', () => {
    expect(initialForm({ start: new Date(2027, 6, 5, 10) }, null).vacation).toBe(false);
  });

  it('Schulfrei: nur bei ganztägig gespeichert und in der Kurzfassung genannt', () => {
    const f = { ...initialForm(ev({ start: '2026-12-09', end: '2026-12-10', allDay: true }), null), schoolFree: true };
    expect(formToInput(f)).toMatchObject({ allDay: true, schoolFree: true });
    expect(moreSummary(f, String)).toBe('Schulfrei');
    const timedF = { ...f, allDay: false };
    expect(formToInput(timedF)).toMatchObject({ allDay: false, schoolFree: false });
    expect(moreSummary(timedF, String)).toBe('');
    const local = ev({
      start: '2026-12-09',
      end: '2026-12-10',
      allDay: true,
      local: {
        id: 'e',
        title: 'Krank',
        start: '2026-12-09',
        end: '2026-12-10',
        allDay: true,
        memberIds: [],
        repeat: 'none',
        repeatUntil: null,
        skip: [],
        schoolFree: true,
        createdBy: null,
        updatedAt: '',
      },
    });
    expect(initialForm(local, null).schoolFree).toBe(true);
  });

  it('Erinnerung: aus dem Termin übernommen, gespeichert, nach Wechsel der Art wieder „wie eingestellt“', () => {
    const base = {
      id: 'e',
      title: 'Zahnarzt',
      start: local(2026, 12, 9, 10),
      end: local(2026, 12, 9, 11),
      allDay: false,
      memberIds: [],
      repeat: 'none' as const,
      repeatUntil: null,
      skip: [],
      createdBy: null,
      updatedAt: '',
    };
    const f = initialForm(ev({ start: base.start, end: base.end, local: { ...base, reminders: [1440] } }), null);
    expect(f.reminders).toEqual([1440]);
    expect(formToInput(f)).toMatchObject({ reminders: [1440] });
    expect(moreSummary(f, String)).toBe('Erinnerung 1 Tag vorher');
    expect(formToInput({ ...f, allDay: true })).toMatchObject({ reminders: null });
    expect(formToInput({ ...f, reminders: [] })).toMatchObject({ reminders: [] });
    expect(moreSummary({ ...f, reminders: [] }, String)).toBe('Keine Erinnerung');
    expect(initialForm(ev({ start: base.start, end: base.end, local: base }), null).reminders).toBeNull();
    expect(initialForm({ start: new Date(2026, 11, 9) }, null).reminders).toBeNull();
  });
});
