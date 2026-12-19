import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseEvent } from './events';
import { initStore } from './store';

beforeAll(() => {
  initStore(mkdtempSync(join(tmpdir(), 'pk-ev-')));
});
const timed = { title: 'Arzt', start: '2026-12-04T09:00:00Z', end: '2026-12-04T10:00:00Z' };

describe('parseEvent', () => {
  it('„Wiederholen bis“ zählt den Beginn-Tag in Ortszeit (Mo 00:30 in Berlin = So 23:30 UTC)', () => {
    const mon = { title: 'Früh', start: '2026-12-06T23:30:00Z', end: '2026-12-07T00:30:00Z', repeat: 'weekly' };
    expect(parseEvent({ ...mon, repeatUntil: '2026-12-06' })).toMatchObject({ ok: false });
    expect(parseEvent({ ...mon, repeatUntil: '2026-12-07' })).toMatchObject({ ok: true });
  });

  it('normalisiert Zeiten und übernimmt nur bekannte Personen (ohne Doppelte)', () => {
    const r = parseEvent({ ...timed, start: '2026-12-04T10:00:00+01:00', memberIds: ['m-1', 'm-1', 'gibt-es-nicht', 'm-2'] });
    expect(r).toMatchObject({ ok: true, v: { start: '2026-12-04T09:00:00.000Z', memberIds: ['m-1', 'm-2'], repeat: 'none' } });
  });

  it('akzeptiert das alte Feld memberId (API-Kompatibilität)', () => {
    expect(parseEvent({ ...timed, memberId: 'm-3' })).toMatchObject({ v: { memberIds: ['m-3'] } });
  });

  it.each([
    [{ ...timed, title: '  ' }, 'Titel'],
    [{ ...timed, end: timed.start }, 'Ende nach Start'],
    [{ ...timed, end: '2027-01-30T00:00:00Z' }, '14 Tage'],
    [{ title: 'x', allDay: true, start: '2026-12-04', end: '2026-12-04' }, 'Datum'],
    [{ title: 'x', allDay: true, start: '2026-02-30', end: '2026-03-01' }, 'Datum'],
    [{ ...timed, repeat: 'stündlich' }, 'Wiederholung'],
    [{ ...timed, repeat: 'weekly', repeatUntil: '2026-11-01' }, 'Wiederholen bis'],
  ])('lehnt ungültige Eingaben ab (%#)', (input, msg) => {
    const r = parseEvent(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(msg);
  });

  it('Teil-Änderung behält den Rest; neue Serie verwirft alte Ausnahmen', () => {
    const prev = {
      id: 'e',
      ...timed,
      start: '2026-12-04T09:00:00.000Z',
      end: '2026-12-04T10:00:00.000Z',
      allDay: false,
      memberIds: ['m-1'],
      repeat: 'weekly' as const,
      repeatUntil: null,
      skip: ['2026-12-11'],
      createdBy: null,
      updatedAt: '',
    };
    expect(parseEvent({ title: 'Neu' }, prev)).toMatchObject({
      v: { title: 'Neu', memberIds: ['m-1'], repeat: 'weekly', skip: ['2026-12-11'] },
    });
    expect(parseEvent({ repeat: 'daily' }, prev)).toMatchObject({ v: { skip: [] } });
    expect(parseEvent({ repeat: 'none' }, prev)).toMatchObject({ v: { repeatUntil: null } });
    // Nur andere Uhrzeit (17 ⇒ 18 Uhr, andere ISO-Schreibweise): ausgelassene Tage bleiben ausgelassen
    expect(parseEvent({ start: '2026-12-04T10:00:00Z', end: '2026-12-04T11:00:00Z' }, prev)).toMatchObject({ v: { skip: ['2026-12-11'] } });
    // Anderer Starttag: Ausnahmen passen nicht mehr
    expect(parseEvent({ start: '2026-12-05T09:00:00Z', end: '2026-12-05T10:00:00Z' }, prev)).toMatchObject({ v: { skip: [] } });
  });

  it('Urlaub: Häkchen wird gespeichert, bleibt beim Bearbeiten, lässt sich abwählen; sonst nicht gesetzt', () => {
    const on = parseEvent({ ...timed, vacation: true });
    expect(on).toMatchObject({ ok: true, v: { vacation: true } });
    expect(parseEvent(timed)).toMatchObject({ ok: true, v: { vacation: undefined } });
    const prev = {
      id: 'e',
      ...timed,
      allDay: false,
      memberIds: [],
      repeat: 'none' as const,
      repeatUntil: null,
      skip: [],
      vacation: true,
      createdBy: null,
      updatedAt: '',
    };
    expect(parseEvent({ title: 'Ostsee' }, prev)).toMatchObject({ v: { vacation: true } });
    expect(parseEvent({ vacation: false }, prev)).toMatchObject({ v: { vacation: undefined } });
  });

  it('Vorfreude: Schalter wird gespeichert, bleibt beim Bearbeiten, lässt sich abwählen', () => {
    expect(parseEvent({ ...timed, countdown: true })).toMatchObject({ ok: true, v: { countdown: true } });
    expect(parseEvent({ ...timed, countdown: 'ja' })).toMatchObject({ ok: true, v: { countdown: undefined } });
    const prev = {
      id: 'e',
      ...timed,
      allDay: false,
      memberIds: [],
      repeat: 'none' as const,
      repeatUntil: null,
      skip: [],
      countdown: true,
      createdBy: null,
      updatedAt: '',
    };
    expect(parseEvent({ title: 'Oma kommt' }, prev)).toMatchObject({ v: { countdown: true } });
    expect(parseEvent({ countdown: false }, prev)).toMatchObject({ v: { countdown: undefined } });
  });

  it('Schulfrei: nur bei ganztägigen Terminen, bleibt beim Bearbeiten, fällt beim Wechsel auf Uhrzeit weg', () => {
    const day = { title: 'Krank', start: '2026-12-09', end: '2026-12-10', allDay: true };
    expect(parseEvent({ ...day, schoolFree: true })).toMatchObject({ ok: true, v: { schoolFree: true } });
    expect(parseEvent({ ...timed, schoolFree: true })).toMatchObject({ ok: true, v: { schoolFree: undefined } });
    const prev = {
      id: 'e',
      ...day,
      memberIds: [],
      repeat: 'none' as const,
      repeatUntil: null,
      skip: [],
      schoolFree: true,
      createdBy: null,
      updatedAt: '',
    };
    expect(parseEvent({ title: 'Brückentag' }, prev)).toMatchObject({ v: { schoolFree: true } });
    expect(parseEvent({ schoolFree: false }, prev)).toMatchObject({ v: { schoolFree: undefined } });
    expect(parseEvent({ ...timed, allDay: false }, prev)).toMatchObject({ v: { schoolFree: undefined } });
  });

  it('Erinnerung je Termin: gespeichert, bleibt beim Bearbeiten, null = wieder wie eingestellt', () => {
    expect(parseEvent({ ...timed, reminders: [1440, 30] })).toMatchObject({ ok: true, v: { reminders: [30, 1440] } });
    expect(parseEvent({ ...timed, reminders: [] })).toMatchObject({ v: { reminders: [] } });
    expect(parseEvent({ ...timed, reminders: [7] })).toMatchObject({ v: { reminders: undefined } });
    const prev = {
      id: 'e',
      ...timed,
      allDay: false,
      memberIds: [],
      repeat: 'none' as const,
      repeatUntil: null,
      skip: [],
      reminders: [60],
      createdBy: null,
      updatedAt: '',
    };
    expect(parseEvent({ title: 'Elternabend' }, prev)).toMatchObject({ v: { reminders: [60] } });
    expect(parseEvent({ reminders: null }, prev)).toMatchObject({ v: { reminders: undefined } });
    // ganztags passt „1 Std. vorher“ nicht mehr ⇒ wieder wie eingestellt
    expect(parseEvent({ start: '2026-12-09', end: '2026-12-10', allDay: true }, prev)).toMatchObject({ v: { reminders: undefined } });
  });
});
