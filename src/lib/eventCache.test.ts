import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../shared/types';
import { QueryClient } from '@tanstack/react-query';
import { covered, coveredEvents, keepFromCache, patchCachedEvent, type Range } from './eventCache';

const day = (d: number) => new Date(2027, 2, d).getTime(); // März 2027, Ortszeit
const ev = (id: string, start: string, end: string, allDay = false, title = id): CalendarEvent =>
  ({ id, title, start, end, allDay, memberIds: [], origin: 'local' }) as unknown as CalendarEvent;

describe('coveredEvents (Termine aus geladenen Zeiträumen)', () => {
  const month: Range = {
    from: day(1),
    to: day(32),
    at: 10,
    events: [
      ev('a', '2027-03-02T09:00:00Z', '2027-03-02T10:00:00Z'),
      ev('b', '2027-03-09', '2027-03-11', true),
      ev('c', '2027-03-20T09:00:00Z', '2027-03-20T10:00:00Z'),
    ],
  };
  it('Woche innerhalb des geladenen Monats: nur ihre Termine, nach Beginn sortiert', () => {
    expect(coveredEvents([month], day(8), day(15))?.map((e) => e.id)).toEqual(['b']);
    expect(coveredEvents([month], day(1), day(8))?.map((e) => e.id)).toEqual(['a']);
  });
  it('Lücke ⇒ nichts (nie eine halbe Woche zeigen); zwei Bereiche ohne Lücke ⇒ zusammen', () => {
    const april: Range = { from: day(32), to: day(62), at: 5, events: [ev('d', '2027-04-02T09:00:00Z', '2027-04-02T10:00:00Z')] };
    expect(coveredEvents([month], day(29), day(36))).toBeUndefined();
    expect(coveredEvents([month, april], day(29), day(36))?.map((e) => e.id)).toEqual(['d']);
    expect(coveredEvents([], day(1), day(2))).toBeUndefined();
  });
  it('in mehreren Bereichen ⇒ einmal, der zuletzt geladene Stand gewinnt', () => {
    const week: Range = {
      from: day(1),
      to: day(8),
      at: 99,
      events: [ev('a', '2027-03-02T09:00:00Z', '2027-03-02T10:00:00Z', false, 'neu')],
    };
    const r = coveredEvents([month, week], day(1), day(8));
    expect(r).toHaveLength(1);
    expect(r![0]!.title).toBe('neu');
  });
  it('inzwischen gelöscht oder verschoben: taucht aus dem älteren Bereich nicht wieder auf', () => {
    // Woche nach dem Löschen von „c“ und dem Verschieben von „a“ neu geladen, der Monat ist älter
    const week: Range = { from: day(1), to: day(8), at: 99, events: [ev('a', '2027-03-03T09:00:00Z', '2027-03-03T10:00:00Z')] };
    const later: Range = { from: day(15), to: day(22), at: 99, events: [] };
    expect(coveredEvents([month, week, later], day(1), day(32))?.map((e) => `${e.id} ${e.start.slice(0, 10)}`)).toEqual([
      'a 2027-03-03',
      'b 2027-03-09',
    ]);
    // Gegenprobe: ohne neueren Bereich über dieselbe Zeit bleibt der ältere Stand
    expect(coveredEvents([month], day(15), day(22))?.map((e) => e.id)).toEqual(['c']);
  });
});

describe('Ausfall: Termine aus Geladenem behalten ihr Alter', () => {
  it('covered: Stand so alt wie der älteste beteiligte Bereich', () => {
    const a: Range = { from: day(1), to: day(15), at: 50, events: [] };
    const b: Range = { from: day(15), to: day(32), at: 20, events: [] };
    expect(covered([a, b], day(10), day(20))?.at).toBe(20);
    expect(covered([a, b], day(1), day(8))?.at).toBe(50);
  });

  it('keepFromCache: setzt die Woche mit der Ladezeit des Monats ein, nicht mit „jetzt“', () => {
    const qc = new QueryClient();
    const loadedAt = Date.now() - 3 * 3_600_000;
    qc.setQueryData(['events', day(1), day(32)], [ev('a', '2027-03-02T09:00:00Z', '2027-03-02T10:00:00Z')], { updatedAt: loadedAt });
    const week = ['events', day(1), day(8)] as const;
    expect(keepFromCache(qc, week)).toBe(true);
    expect(qc.getQueryData<CalendarEvent[]>(week)?.map((e) => e.id)).toEqual(['a']);
    expect(qc.getQueryState(week)?.dataUpdatedAt).toBe(loadedAt);
    // Gegenprobe: nicht abgedeckt ⇒ nichts eingesetzt
    expect(keepFromCache(qc, ['events', day(30), day(37)])).toBe(false);
    expect(qc.getQueryData(['events', day(30), day(37)])).toBeUndefined();
  });
});

describe('patchCachedEvent (Termin ziehen)', () => {
  it('ändert den Termin überall, erneuert aber keine Ladezeit; fremde Zeiträume bleiben dieselben', () => {
    const qc = new QueryClient();
    const old = Date.now() - 2 * 86_400_000,
      fresh = Date.now() - 60_000;
    const month = ['events', day(1), day(32)],
      other = ['events', day(32), day(60)];
    qc.setQueryData(month, [ev('a', '2027-03-02T09:00:00Z', '2027-03-02T10:00:00Z')], { updatedAt: fresh });
    const otherData = [ev('b', '2027-04-02T09:00:00Z', '2027-04-02T10:00:00Z')];
    qc.setQueryData(other, otherData, { updatedAt: old });
    patchCachedEvent(qc, 'a', (e) => ({ ...e, start: '2027-03-02T11:00:00Z' }));
    expect(qc.getQueryData<CalendarEvent[]>(month)?.[0]?.start).toBe('2027-03-02T11:00:00Z');
    expect(qc.getQueryState(month)?.dataUpdatedAt).toBe(fresh);
    expect(qc.getQueryData(other)).toBe(otherData);
    expect(qc.getQueryState(other)?.dataUpdatedAt).toBe(old);
  });
});
