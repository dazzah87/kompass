import { describe, expect, it } from 'vitest';
import { planDays } from './vacation.ts';
import { awayTrips, bothAway } from './vacationAway.ts';

const trip = (title: string, from: string, toExcl: string, memberIds: string[]) => ({
  title,
  start: from,
  end: toExcl,
  allDay: true,
  origin: 'feed' as const,
  memberIds,
});
const both = (events: ReturnType<typeof trip>[], parents = ['m-1', 'm-2']) =>
  bothAway(planDays(events, '2027-03-01', '2027-03-31'), parents, awayTrips(events));

describe('awayTrips', () => {
  it('nur Dienstreisen mit Person, letzter Tag einschließlich, nach Datum', () => {
    const list = awayTrips([
      trip('Tagung Leipzig', '2027-03-17', '2027-03-19', ['m-2']),
      trip('Dienstreise Berlin', '2027-03-16', '2027-03-19', ['m-1']),
      trip('Urlaub', '2027-03-01', '2027-03-05', ['m-1']),
      trip('Tagung', '2027-03-01', '2027-03-02', []),
    ]);
    expect(list).toEqual([
      { title: 'Dienstreise Berlin', from: '2027-03-16', to: '2027-03-18', memberIds: ['m-1'] },
      { title: 'Tagung Leipzig', from: '2027-03-17', to: '2027-03-18', memberIds: ['m-2'] },
    ]);
  });
});

describe('bothAway', () => {
  const papa = trip('Dienstreise Berlin', '2027-03-16', '2027-03-19', ['m-1']);
  it('nur die Tage, an denen beide weg sind, mit beiden Reisen', () => {
    const [b, ...rest] = both([papa, trip('Tagung Leipzig', '2027-03-17', '2027-03-19', ['m-2'])]);
    expect(rest).toEqual([]);
    expect(b).toMatchObject({ from: '2027-03-17', to: '2027-03-18', days: 2 });
    expect(b!.trips.map((t) => t.title)).toEqual(['Dienstreise Berlin', 'Tagung Leipzig']);
  });
  it('Gegenprobe: nacheinander statt gleichzeitig; nur ein Elternteil', () => {
    expect(both([papa, trip('Tagung', '2027-03-19', '2027-03-20', ['m-2'])])).toEqual([]);
    expect(both([papa], ['m-1'])).toEqual([]);
  });
});
