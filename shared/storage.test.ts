import { describe, expect, it } from 'vitest';
import { partsText, sizeText } from './storage';

describe('Datenbank-Größe im Zustand', () => {
  it('sizeText: Bytes, KB, MB mit Komma', () => {
    expect(sizeText(512)).toBe('512 Bytes');
    expect(sizeText(2048)).toBe('2 KB');
    expect(sizeText(1.45 * 1024 * 1024)).toBe('1,4 MB');
  });
  it('partsText: nur benannte Teile, die größten zuerst, mit Anzahl', () => {
    const parts = [
      { key: 'vapid', bytes: 900_000, count: 2 },
      { key: 'events', bytes: 410 * 1024, count: 1234 },
      { key: 'todos', bytes: 80 * 1024, count: 95 },
      { key: 'remindersCheckedAt', bytes: 30, count: null },
      { key: 'settings', bytes: 4096, count: 20 },
      { key: 'contacts', bytes: 1024, count: 3 },
    ];
    expect(partsText(parts)).toBe('Termine 410 KB (1.234) · Aufgaben 80 KB (95) · Einstellungen 4 KB (20)');
  });
});
