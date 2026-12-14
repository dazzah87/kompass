import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../shared/settings-types';
import { DISMISSED_KEY, dismiss, freshlyHidden, hiddenKey, hiddenText, loadDismissed } from './hiddenAreas';

const off = { ...DEFAULT_SETTINGS.features, school: false, vacation: false, contacts: false };
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('freshlyHidden', () => {
  it('zeigt frisch ausgeblendete Bereiche, die noch aus sind', () => {
    expect(freshlyHidden(off, { school: '2026-12-10', vacation: '2026-12-14' }, '2026-12-14', new Set())).toEqual(['school', 'vacation']);
  });
  it('nicht mehr nach 14 Tagen, nicht wenn wieder an, nicht ohne Vermerk', () => {
    expect(freshlyHidden(off, { school: '2026-11-29' }, '2026-12-14', new Set())).toEqual([]);
    expect(freshlyHidden(off, { school: '2026-11-30' }, '2026-12-14', new Set())).toEqual(['school']);
    expect(freshlyHidden({ ...off, school: true }, { school: '2026-12-13' }, '2026-12-14', new Set())).toEqual([]);
    expect(freshlyHidden(off, {}, '2026-12-14', new Set())).toEqual([]);
  });
  it('weggetippt bleibt weg – nur derselbe Tag', () => {
    const seen = new Set([hiddenKey('school', '2026-12-10')]);
    expect(freshlyHidden(off, { school: '2026-12-10' }, '2026-12-14', seen)).toEqual([]);
    expect(freshlyHidden(off, { school: '2026-12-12' }, '2026-12-14', seen)).toEqual(['school']);
  });
  it('Datum in der Zukunft (Uhr verstellt) zählt nicht', () => {
    expect(freshlyHidden(off, { school: '2026-12-20' }, '2026-12-14', new Set())).toEqual([]);
  });
});

describe('hiddenText', () => {
  it('ein, zwei, drei Bereiche', () => {
    expect(hiddenText(['school'])).toBe('Stundenplan wurde ausgeblendet – vier Wochen lang nicht benutzt');
    expect(hiddenText(['school', 'vacation'])).toBe('Stundenplan und Urlaubsansicht wurden ausgeblendet – vier Wochen lang nicht benutzt');
    expect(hiddenText(['shopping', 'school', 'contacts'])).toMatch(/^Einkaufsliste, Stundenplan und Wichtige Nummern wurden/);
  });
});

describe('Gerätespeicher', () => {
  it('merkt Weggetipptes und vergisst Veraltetes', () => {
    const s = mem();
    s.m.set(DISMISSED_KEY, JSON.stringify(['contacts|2026-01-01']));
    dismiss(s, [hiddenKey('school', '2026-12-10')], { school: '2026-12-10' });
    expect([...loadDismissed(s)]).toEqual(['school|2026-12-10']);
  });
  it('kaputter oder fehlender Speicher stört nicht', () => {
    const s = mem();
    s.m.set(DISMISSED_KEY, '{kaputt');
    expect(loadDismissed(s).size).toBe(0);
    expect(loadDismissed(null).size).toBe(0);
    s.m.set(DISMISSED_KEY, JSON.stringify([1, 'a']));
    expect([...loadDismissed(s)]).toEqual(['a']);
    expect(() =>
      dismiss(
        {
          getItem: () => null,
          setItem: () => {
            throw new Error('voll');
          },
        },
        ['x'],
        {},
      ),
    ).not.toThrow();
  });
});
