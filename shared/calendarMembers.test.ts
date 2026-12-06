import { describe, expect, it } from 'vitest';
import { calendarMembers } from './calendarMembers';

describe('calendarMembers', () => {
  it('Kalender in einer Personenkarte ohne Auswahl gehört dieser Person', () => {
    expect(calendarMembers({ memberId: 'm-1', memberIds: [] })).toEqual(['m-1']);
  });
  it('bewusst gewählte Personen gelten – auch ohne die Person der Karte', () => {
    expect(calendarMembers({ memberId: 'm-1', memberIds: ['m-3', 'm-1'] })).toEqual(['m-3', 'm-1']);
    expect(calendarMembers({ memberId: 'm-1', memberIds: ['m-3'] })).toEqual(['m-3']);
  });
  it('Familien-Kalender ohne Auswahl ⇒ ganze Familie', () => {
    expect(calendarMembers({ memberId: null, memberIds: [] })).toEqual([]);
  });
});
