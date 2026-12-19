import { describe, expect, it } from 'vitest';
import type { SyncAccount } from '../../shared/types';
import { LOCAL_KEY, preselect, targetOptions, writableCalendar } from './targets';

const acc = (
  id: string,
  memberId: string | null,
  provider: SyncAccount['provider'] = 'google',
  cals = [{ id: 'p', name: 'Haupt', enabled: true, writable: true }],
): SyncAccount => ({
  id,
  memberId,
  provider,
  email: `${id}@example.org`,
  calendars: cals,
  defaultCalendarId: null,
  lastSync: null,
  lastError: null,
  lastErrorKind: null,
  serverUrl: provider === 'caldav' ? 'https://caldav.icloud.com' : undefined,
});

describe('Ziel-Konto für neue Termine', () => {
  it('ohne Konto: nur Kompass, automatisch gewählt', () => {
    const o = targetOptions([], 'm1', ['m1']);
    expect(o.map((x) => x.key)).toEqual([LOCAL_KEY]);
    expect(preselect(o)).toBe(LOCAL_KEY);
  });

  it('genau ein Konto: wird automatisch genommen', () => {
    const o = targetOptions([acc('a', 'm1'), acc('fremd', 'm2')], 'm1', ['m2']);
    expect(o.map((x) => x.key)).toEqual(['a', LOCAL_KEY]);
    expect(preselect(o)).toBe('a');
    expect(o[0]!.target).toEqual({ accountId: 'a', calendarId: 'p' });
  });

  it('mehrere Konten: muss gefragt werden', () => {
    const o = targetOptions([acc('a', 'm1'), acc('b', 'm1', 'microsoft'), acc('c', 'm1', 'caldav')], 'm1', []);
    expect(o.map((x) => x.label.split(' ·')[0])).toEqual(['Google', 'Outlook', 'iCloud', 'Nur in Kompass']);
    expect(preselect(o)).toBeNull();
  });

  it('ohne eigene Konten (z. B. Display): Konten der gewählten Personen', () => {
    const o = targetOptions([acc('a', 'm1'), acc('b', 'm2')], null, ['m2']);
    expect(o.map((x) => x.key)).toEqual(['b', LOCAL_KEY]);
  });

  it('nur beschreibbare Kalender; Standard-Kalender bevorzugt', () => {
    const ro = acc('r', 'm1', 'google', [{ id: 'f', name: 'Feiertage', enabled: true, writable: false }]);
    expect(targetOptions([ro], 'm1', []).map((x) => x.key)).toEqual([LOCAL_KEY]);
    const two = {
      ...acc('a', 'm1', 'google', [
        { id: 'x', name: 'Privat', enabled: true, writable: true },
        { id: 'y', name: 'Familie', enabled: true, writable: true },
      ]),
      defaultCalendarId: 'y',
    };
    expect(writableCalendar(two)?.id).toBe('y');
    expect(targetOptions([two], 'm1', [])[0]!.label).toContain('(Familie)');
  });
});
