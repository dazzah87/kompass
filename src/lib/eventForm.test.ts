import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../shared/types';
import { formToInput, initialForm, moveStartDate } from './eventForm';

const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const ev = (p: Partial<CalendarEvent>): CalendarEvent => ({ id: 'e', title: 'Reise', start: '', end: '', allDay: false, memberId: null, origin: 'local', calendarId: null, ...p });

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

  it('ganztägig: Ende exklusiv', () => {
    const f = initialForm(ev({ allDay: true, start: '2026-12-24', end: '2026-12-27' }), null);
    expect(f.endDate).toBe('2026-12-26');
    expect(formToInput(f)).toMatchObject({ allDay: true, start: '2026-12-24', end: '2026-12-27' });
  });

  it('neuer Termin ohne Uhrzeit startet zur nächsten vollen Stunde', () => {
    const f = initialForm({ start: new Date(2026, 11, 4) }, 'm-1', new Date(2026, 11, 3, 14, 20));
    expect([f.date, f.from, f.to, f.memberId]).toEqual(['2026-12-04', '15:00', '16:00', 'm-1']);
  });

  it('Verschieben des Beginns nimmt das Ende mit', () => {
    const f = initialForm(ev({ start: local(2026, 12, 4, 18), end: local(2026, 12, 6, 14) }), null);
    expect(moveStartDate(f, '2026-12-10').endDate).toBe('2026-12-12');
  });
});
