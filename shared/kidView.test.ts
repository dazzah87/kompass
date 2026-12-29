import { describe, expect, it } from 'vitest';
import { KID_VIEWS, kidDayRules, kidViewOf, parseKidViews, suggestList } from './kidView';
import { DEFAULT_GOAL } from './weekGoal';

const base = { ranks: true, rewards: true, weekGoals: {}, kidViews: {} };

describe('Ansicht je Kind', () => {
  it('ohne Angabe (auch aus altem Zwischenspeicher): Bilder mit Sternen, Stufen und Belohnungen wie bisher', () => {
    expect(kidDayRules(base, 'a')).toEqual({ view: 'pictures', goal: null, ranks: true, rewards: true });
    expect(kidViewOf({}, 'a')).toBe('pictures');
    expect(kidDayRules({ ...base, ranks: false, rewards: false }, 'a')).toMatchObject({ ranks: false, rewards: false });
  });
  it('Liste: Wochenziel statt Sternen, nur für dieses Kind', () => {
    const t = { ...base, weekGoals: { a: { goal: 9, allowance: 2 } }, kidViews: { a: { view: 'list' as const } } };
    expect(kidDayRules(t, 'a')).toEqual({ view: 'list', goal: { goal: 9, allowance: 2 }, ranks: false, rewards: false });
    expect(kidDayRules(t, 'b').goal).toBeNull();
  });
  it('Liste ohne gespeichertes Ziel nimmt die Vorgabe; zurück auf Bilder ruht das Ziel nur', () => {
    expect(kidDayRules({ ...base, kidViews: { a: { view: 'list' } } }, 'a').goal).toEqual({ goal: DEFAULT_GOAL, allowance: null });
    expect(kidDayRules({ ...base, weekGoals: { a: { goal: 9, allowance: 2 } } }, 'a')).toMatchObject({ view: 'pictures', goal: null });
  });
  it('prüft Eingaben: Unbekanntes fällt weg, Unsinn lässt die alte Liste stehen', () => {
    expect(
      parseKidViews({
        a: { view: 'list', x: 1 },
        b: { view: 'week' },
        c: null,
        'd e': { view: 'list' },
        f: { view: 'pictures', asked: true },
      }),
    ).toEqual({
      a: { view: 'list' },
      f: { view: 'pictures', asked: true },
    });
    expect(parseKidViews(JSON.parse('{"__proto__":{"view":"list"}}'))).toEqual({});
    for (const x of [undefined, null, [], 'list']) expect(parseKidViews(x)).toBeUndefined();
  });
  it('Ansichten haben eindeutige Schlüssel', () => expect(new Set(KID_VIEWS.map((v) => v.id)).size).toBe(KID_VIEWS.length));
});

describe('Vorschlag „Liste“', () => {
  const kid = { id: 'a', birthday: '2018-12-10' };
  it('erst ab dem 8. Geburtstag', () => {
    expect(suggestList(base, kid, '2026-12-09')).toBeNull();
    expect(suggestList(base, kid, '2026-12-10')).toBe(8);
  });
  it('nicht ohne Geburtsdatum, nicht mit Liste, nicht nach „Nicht jetzt“', () => {
    expect(suggestList(base, { id: 'a', birthday: null }, '2026-12-10')).toBeNull();
    expect(suggestList({ kidViews: { a: { view: 'list' } } }, kid, '2026-12-10')).toBeNull();
    expect(suggestList({ kidViews: { a: { view: 'pictures', asked: true } } }, kid, '2030-12-10')).toBeNull();
  });
});
