import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../shared/types';
import { coveredEvents, type Range } from './eventCache';

const day = (d: number) => new Date(2027, 2, d).getTime(); // März 2027, Ortszeit
const ev = (id: string, start: string, end: string, allDay = false, title = id): CalendarEvent =>
  ({ id, title, start, end, allDay, memberIds: [], origin: 'local' }) as unknown as CalendarEvent;

describe('coveredEvents (Termine aus geladenen Zeiträumen)', () => {
  const month: Range = { from: day(1), to: day(32), at: 10, events: [
    ev('a', '2027-03-02T09:00:00Z', '2027-03-02T10:00:00Z'),
    ev('b', '2027-03-09', '2027-03-11', true),
    ev('c', '2027-03-20T09:00:00Z', '2027-03-20T10:00:00Z'),
  ] };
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
    const week: Range = { from: day(1), to: day(8), at: 99, events: [ev('a', '2027-03-02T09:00:00Z', '2027-03-02T10:00:00Z', false, 'neu')] };
    const r = coveredEvents([month, week], day(1), day(8));
    expect(r).toHaveLength(1);
    expect(r![0]!.title).toBe('neu');
  });
});
