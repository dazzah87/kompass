import { describe, expect, it } from 'vitest';
import { standShort, standText } from './contact';

describe('standText (Hinweis beim Ausfall)', () => {
  const now = new Date(2027, 2, 10, 21, 5).getTime();
  it('heute, gestern, früher', () => {
    expect(standText(new Date(2027, 2, 10, 20, 45).getTime(), now)).toBe('Stand von 20:45 Uhr');
    expect(standText(new Date(2027, 2, 9, 7, 3).getTime(), now)).toBe('Stand von gestern, 07:03 Uhr');
    expect(standText(new Date(2027, 2, 1, 18, 0).getTime(), now)).toBe('Stand vom 1.3., 18:00 Uhr');
    expect(standText(0, now)).toBe('Stand unbekannt');
  });
});

describe('standShort (Schild neben dem Titel)', () => {
  const now = new Date(2027, 2, 10, 21, 0).getTime();
  it('heute mit Uhrzeit, sonst nur der Tag', () => {
    expect(standShort(new Date(2027, 2, 10, 20, 45).getTime(), now)).toBe('Stand 20:45');
    expect(standShort(new Date(2027, 2, 9, 7, 3).getTime(), now)).toBe('Stand gestern');
    expect(standShort(new Date(2027, 2, 1, 18, 0).getTime(), now)).toBe('Stand 1.3.');
    expect(standShort(0, now)).toBe('Stand unbekannt');
  });
});
