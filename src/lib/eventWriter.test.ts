import { describe, expect, it } from 'vitest';
import { asEvent, type LooseEvent } from '../../shared/testEvent';
import type { CalendarEvent, LocalEvent } from '../../shared/types';
import { eventWriter, toInput, type EventApi } from './eventWriter';

/** Fake: schreibt jeden Aufruf mit */
function fake() {
  const calls: [string, ...unknown[]][] = [];
  const rec =
    (name: string) =>
    (...a: unknown[]) => {
      calls.push([name, ...a]);
      return Promise.resolve({ updatedAt: 'neu' });
    };
  const api = Object.fromEntries(
    [
      'addEvent',
      'updateEvent',
      'deleteEvent',
      'skipOccurrence',
      'unskipOccurrence',
      'addRemoteEvent',
      'updateRemoteEvent',
      'setRemotePeople',
      'deleteRemoteEvent',
    ].map((n) => [n, rec(n)]),
  ) as unknown as EventApi;
  return { w: eventWriter(api), calls };
}

const local: LocalEvent = {
  id: 'l1',
  title: 'Yoga',
  start: '2026-12-09T17:00:00.000Z',
  end: '2026-12-09T18:00:00.000Z',
  allDay: false,
  memberIds: ['m-1'],
  repeat: 'weekly',
  repeatUntil: null,
  skip: [],
  vacation: true,
  reminders: [1440],
  createdBy: null,
  updatedAt: 'alt',
};
const ev = (p: Partial<LooseEvent>): CalendarEvent =>
  asEvent({
    id: 'e',
    title: 'Yoga',
    start: local.start,
    end: local.end,
    allDay: false,
    memberIds: ['m-1'],
    origin: 'local',
    calendarId: null,
    ...p,
  });
const remote = { accountId: 'a', calendarId: 'c', eventId: 'g1', recurring: false };
const v = toInput(local);

describe('Termin-Schreiber', () => {
  it('eigener Termin: ändern mit Stand beim Öffnen; ohne Stand überschreibt', async () => {
    const { w, calls } = fake();
    await w.save(ev({ local }), v, { base: 'alt' });
    await w.save(ev({ local }), v);
    expect(calls.map((c) => [c[0], (c[2] as { baseUpdatedAt?: string }).baseUpdatedAt])).toEqual([
      ['updateEvent', 'alt'],
      ['updateEvent', undefined],
    ]);
  });

  it('neu: in Kompass oder im gewählten Online-Kalender (mit Schlüssel gegen Doppelte)', async () => {
    const { w, calls } = fake();
    await w.save(null, v, { writeId: 'y' });
    await w.save(null, v, { target: { accountId: 'a', calendarId: 'c' }, writeId: 'x' });
    expect(calls.map((c) => c[0])).toEqual(['addEvent', 'addRemoteEvent']);
    expect(calls[0]![2]).toBe('y');
    expect(calls[1]![3]).toBe('x');
  });

  it('Online-Termin: nur Geändertes – „Für wen?“ allein geht nicht an den Anbieter', async () => {
    const { w, calls } = fake();
    const e = ev({ origin: 'remote', remote, location: undefined, notes: undefined });
    await w.save(e, { ...toInput(e), memberIds: ['m-2'] });
    expect(calls.map((c) => c[0])).toEqual(['setRemotePeople']);
    await w.save(e, { ...toInput(e), title: 'Pilates' });
    expect(calls.map((c) => c[0])).toEqual(['setRemotePeople', 'updateRemoteEvent']);
  });

  it('verschieben: eigener Termin nur Zeit (+ Stand), Online-Termin ganze Eingabe', async () => {
    const { w, calls } = fake();
    const s = new Date('2026-12-09T18:00:00.000Z'),
      en = new Date('2026-12-09T19:00:00.000Z');
    await w.move(ev({ local }), s, en, true);
    await w.move(ev({ origin: 'remote', remote }), s, en);
    expect(calls[0]).toEqual(['updateEvent', 'l1', { start: s.toISOString(), end: en.toISOString(), baseUpdatedAt: 'alt' }]);
    expect(calls[1]![0]).toBe('updateRemoteEvent');
    expect(calls[1]![2]).toMatchObject({ title: 'Yoga', start: s.toISOString(), allDay: false, repeat: 'none' });
  });

  it('löschen und zurückholen: Vorkommen aus- und einblenden, Serie neu anlegen mit allen Schaltern, Online-Serie nicht', async () => {
    const { w, calls } = fake();
    await w.remove(ev({ local }), 'one', '2026-12-09');
    await w.restorer(ev({ local }), 'one', '2026-12-09')!();
    await w.restorer(ev({ local }), 'series', '2026-12-09')!();
    expect(calls.map((c) => c[0])).toEqual(['skipOccurrence', 'unskipOccurrence', 'addEvent']);
    expect(calls[2]![1]).toMatchObject({ repeat: 'weekly', vacation: true, reminders: [1440] });
    expect(w.restorer(ev({ origin: 'remote', remote: { ...remote, recurring: true } }), 'one', '2026-12-09')).toBeUndefined();
    await w.remove(ev({ origin: 'remote', remote }), 'series', '2026-12-09');
    expect(calls.at(-1)).toEqual(['deleteRemoteEvent', remote, 'series', local.start, false]);
  });
});
