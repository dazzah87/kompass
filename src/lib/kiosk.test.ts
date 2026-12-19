import { describe, expect, it } from 'vitest';
import { KIOSK_STEPS, kioskSeen, markKioskSeen } from './kiosk';

describe('Wand-iPad einrichten', () => {
  it('enthält die vier iPad-Schritte und die Eltern-PIN, jeder mit Weg', () => {
    expect(KIOSK_STEPS.map((s) => s.title)).toEqual([
      'Vom Home-Bildschirm öffnen',
      'Bildschirm bleibt an',
      'Nur Kompass – Geführter Zugriff',
      'Dauerstrom, Akku schonen',
      'Eltern-PIN festlegen',
    ]);
    for (const s of KIOSK_STEPS) expect(s.how.length).toBeGreaterThan(30);
  });
  it('einmal je Gerät; ohne Speicher (privat) lieber nicht bei jedem Start zeigen', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(kioskSeen(store)).toBe(false);
    markKioskSeen(store);
    expect(kioskSeen(store)).toBe(true);
    expect(
      kioskSeen({
        getItem: () => {
          throw new Error('gesperrt');
        },
      }),
    ).toBe(true);
    expect(() =>
      markKioskSeen({
        setItem: () => {
          throw new Error('voll');
        },
      }),
    ).not.toThrow();
  });
});
