import { describe, expect, it } from 'vitest';
import { DEFAULT_REMINDERS } from './reminders.ts';
import { tripNoticeDue, tripNotices } from './tripNotice.ts';
import { zonedTime } from './zone.ts';

const TZ = 'Europe/Berlin';
const trip = (title: string, from: string, toExcl: string, memberIds: string[]) => ({
  title,
  start: from,
  end: toExcl,
  allDay: true,
  origin: 'feed' as const,
  memberIds,
});
const user = (id: string, memberId: string | null) => ({ id, memberId, reminders: DEFAULT_REMINDERS });
const users = [user('u1', 'm-1'), user('u2', 'm-2'), user('wand', null)];
const members = [
  { id: 'm-1', name: 'Nutzer 1' },
  { id: 'm-2', name: 'Nutzer 2' },
];
const P = ['m-1', 'm-2'];

describe('tripNoticeDue', () => {
  const six = zonedTime('2026-12-08', '18:00', TZ);
  it('um 18 Uhr fällig für morgen, sonst nicht', () => {
    expect(tripNoticeDue(six - 60_000, six, TZ)).toBe('2026-12-09');
    expect(tripNoticeDue(six, six + 60_000, TZ)).toBeNull();
  });
});

describe('tripNotices', () => {
  it('Reise beginnt morgen: nur der Elternteil, der da bleibt, bekommt „Morgen bist du allein“', () => {
    const out = tripNotices([trip('Tagung Mannheim', '2026-12-09', '2026-12-12', ['m-2'])], users, '2026-12-09', P, members, TZ);
    expect(out).toEqual([
      {
        userId: 'u1',
        message: { title: 'Morgen bist du allein', body: 'Nutzer 2: Tagung Mannheim bis Fr 11.12.', url: '/', tag: 'reise-2026-12-09' },
      },
    ]);
  });
  it('eintägige Reise ohne „bis“', () => {
    expect(tripNotices([trip('DGP', '2026-12-09', '2026-12-10', ['m-2'])], users, '2026-12-09', P, members, TZ)[0]!.message.body).toBe(
      'Nutzer 2: DGP',
    );
  });
  it('Gegenprobe: Reise läuft schon (begann heute) oder beginnt übermorgen – keine Nachricht', () => {
    expect(tripNotices([trip('Tagung', '2026-12-08', '2026-12-12', ['m-2'])], users, '2026-12-09', P, members, TZ)).toEqual([]);
    expect(tripNotices([trip('Tagung', '2026-12-10', '2026-12-12', ['m-2'])], users, '2026-12-09', P, members, TZ)).toEqual([]);
    expect(tripNotices([trip('Urlaub', '2026-12-09', '2026-12-12', ['m-2'])], users, '2026-12-09', P, members, TZ)).toEqual([]);
  });
  it('beide unterwegs: beide bekommen „Wer betreut die Kinder?“', () => {
    const out = tripNotices(
      [trip('Dienstreise Berlin', '2026-12-08', '2026-12-11', ['m-1']), trip('Tagung Leipzig', '2026-12-09', '2026-12-11', ['m-2'])],
      users,
      '2026-12-09',
      P,
      members,
      TZ,
    );
    expect(out.map((n) => n.userId)).toEqual(['u1', 'u2']);
    expect(out[0]!.message).toMatchObject({
      title: 'Morgen seid ihr beide unterwegs',
      body: 'Wer betreut die Kinder? Nutzer 1: Dienstreise Berlin bis Do 10.12. · Nutzer 2: Tagung Leipzig bis Do 10.12.',
    });
  });
  it('zweite Reise schließt an eine laufende an: keine neue Nachricht', () => {
    const ts = [trip('Tagung X', '2026-12-07', '2026-12-12', ['m-2']), trip('Dienstreise Y', '2026-12-09', '2026-12-11', ['m-2'])];
    expect(tripNotices(ts, users, '2026-12-09', P, members, TZ)).toEqual([]);
  });
  it('zwei Reisen ab morgen: die neue steht in der Nachricht', () => {
    const ts = [trip('Tagung X', '2026-12-09', '2026-12-12', ['m-2']), trip('Dienstreise Y', '2026-12-10', '2026-12-11', ['m-2'])];
    expect(tripNotices(ts, users, '2026-12-09', P, members, TZ)[0]!.message.body).toBe('Nutzer 2: Tagung X bis Fr 11.12.');
  });
  it('„Dienstreisen“ abgeschaltet: keine Nachricht für diesen Login', () => {
    const off = [{ ...users[0]!, reminders: { ...DEFAULT_REMINDERS, trips: false } }, users[1]!];
    expect(tripNotices([trip('Tagung', '2026-12-09', '2026-12-10', ['m-2'])], off, '2026-12-09', P, members, TZ)).toEqual([]);
  });
  it('nur ein Elternteil: nichts', () => {
    expect(tripNotices([trip('Tagung', '2026-12-09', '2026-12-10', ['m-2'])], users, '2026-12-09', ['m-2'], members, TZ)).toEqual([]);
  });
});
