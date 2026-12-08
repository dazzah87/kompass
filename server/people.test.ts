// Eine Kinder-Regel für den Server: Stundenplan, Sterne und Erinnerungen fragen alle isKid/kidIds.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Member } from '../shared/types.ts';
import { createMember, hasParentLogin, isKid, kidIds } from './people.ts';
import { getDb } from './store';
import { testApp } from './test-utils';

const member = (name: string, extra: Partial<Member> = {}) => Object.assign(createMember(name), extra);

beforeEach(() => { testApp(); getDb().members = []; getDb().users = []; });

describe('isKid / kidIds', () => {
  it('Kind ja; Eltern-Login, Verwandte und Volljährige nein', () => {
    const kid = member('Kind');
    const relative = member('Verwandte', { relative: true });
    const adult = member('Erwachsen', { birthday: '1990-01-01' });
    const parent = member('Eltern');
    const wall = member('Wand-Kind');
    const base = { passwordHash: '', createdAt: '', lastLoginAt: null, onboardedAt: null, reminders: { lead: 10, scope: 'mine' as const, weekly: false, weeklyAt: '18:00' } };
    getDb().users.push(
      { ...base, id: 'u1', username: 'nutzer1', displayName: 'Nutzer 1', role: 'member', memberId: parent.id },
      { ...base, id: 'u2', username: 'wand', displayName: 'Wand', role: 'display', memberId: wall.id },
    );
    expect(hasParentLogin(parent.id)).toBe(true);
    expect(hasParentLogin(wall.id)).toBe(false); // Wand-iPad ist kein Eltern-Login
    expect([kid, relative, adult, parent, wall].map((m) => isKid(m))).toEqual([true, false, false, false, true]);
    expect([...kidIds()].sort()).toEqual([kid.id, wall.id].sort());
  });

  it('wird am 18. Geburtstag erwachsen', () => {
    const kid = member('Kind', { birthday: '2008-12-08' });
    expect(isKid(kid, '2026-12-07')).toBe(true);
    expect(isKid(kid, '2026-12-08')).toBe(false);
  });
});
