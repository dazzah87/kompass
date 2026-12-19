// Sterne-Konto ohne HTTP: Stand, Feier, Einlösen, Neubeginn und Löschen einer Person.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Redemption } from '../shared/rewards.ts';
import { createMember } from './people.ts';
import { clearStars, markSeen, redeem, spendableFor, starCounts, unredeem } from './stars.ts';
import { getDb } from './store';
import { testApp } from './test-utils';

const r = (id: string, memberId: string, cost: number): Redemption => ({
  id,
  memberId,
  rewardId: 'rw',
  title: 'Eis',
  icon: '🍦',
  cost,
  at: '2026-12-09T10:00:00.000Z',
  doneAt: null,
});
let kid: string;

beforeEach(() => {
  testApp();
  const db = getDb();
  const m = createMember('Kind');
  db.members = [m];
  kid = m.id;
  db.starTotals = { [kid]: 5 };
  db.todoLog = [{ todoId: 't1', memberId: kid, day: '2026-12-09' }];
  db.redemptions = [];
  db.rankSeen = {};
});

describe('Sterne-Konto', () => {
  it('einlösen nur mit genug Sternen; zurücknehmen gibt sie wieder frei', () => {
    expect(redeem(r('a', kid, 3), 3)).toBe(true);
    expect(spendableFor(kid)).toBe(2);
    expect(redeem(r('b', kid, 3), 3)).toBe(false);
    expect(getDb().redemptions).toHaveLength(1);
    unredeem('a');
    expect(spendableFor(kid)).toBe(5);
    expect(starCounts()[kid]).toMatchObject({ total: 5, spendable: 5, seen: -1 });
  });

  it('Feier nur höher, nie zurück; ungültige Stufe ⇒ null', () => {
    expect(markSeen(kid, 2)).toBe(2);
    expect(markSeen(kid, 1)).toBe(2);
    expect(markSeen(kid, -1)).toBeNull();
    expect(markSeen(kid, 1.5)).toBeNull();
  });

  it('Neu beginnen: alles weg, Gesamtzahl 0; Person löschen: auch der Eintrag weg', () => {
    redeem(r('a', kid, 1), 1);
    markSeen(kid, 1);
    clearStars(kid, true);
    expect(getDb()).toMatchObject({ starTotals: { [kid]: 0 }, todoLog: [], redemptions: [], rankSeen: {} });
    clearStars(kid, false);
    expect(getDb().starTotals).toEqual({});
  });
});
