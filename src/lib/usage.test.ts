import { describe, expect, it } from 'vitest';
import { usageToReport } from './usage';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('usageToReport', () => {
  it('meldet einen Bereich je Tag nur einmal', () => {
    const s = mem();
    expect(usageToReport('contacts', '2026-12-09', s)).toBe('contacts');
    expect(usageToReport('contacts', '2026-12-09', s)).toBeNull();
    expect(usageToReport('vacation', '2026-12-09', s)).toBe('vacation');
    expect(usageToReport('contacts', '2026-12-10', s)).toBe('contacts');
  });

  it('Kalender, Aufgaben, Listen, Einstellungen zählen nicht', () => {
    const s = mem();
    for (const v of ['calendar', 'chores', 'lists', 'settings']) expect(usageToReport(v, '2026-12-09', s)).toBeNull();
  });

  it('übersteht kaputten Speicher', () => {
    const s = mem();
    s.setItem('pk.usage', '{kaputt');
    expect(usageToReport('vacation', '2026-12-09', s)).toBe('vacation');
  });
});
