// Gleiche Texte wie vorher mit date-fns + deutschem Sprachpaket – nur ohne das Paket im Startpaket.
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { describe, expect, it } from 'vitest';
import { dayKey, fmt } from './fmt';

// alle Muster, die die App benutzt (grep „fmt(“)
const PATTERNS = [
  'HH:mm',
  'ss',
  'd',
  'd.',
  'd.M.',
  'dd.MM.',
  'd.M.yyyy',
  'd. MMM',
  'd. MMMM',
  'd. MMM, HH:mm',
  'EEE',
  'EE d.M.',
  'EEE d.',
  'EEE d.M., HH:mm',
  'EEE HH:mm',
  'EEE, d. MMM',
  'EEE, d. MMM yyyy',
  'EEEE',
  'EEEEEE',
  'EEEE, d. MMMM',
  'EEEE, d. MMMM yyyy',
  'EEEE, d. MMMM, HH:mm',
  'MMM yyyy',
  'LLLL yyyy',
  'yyyy-MM-dd',
  'I',
];

describe('fmt (Intl statt Sprachpaket)', () => {
  it('liefert für jeden Monat und Wochentag dasselbe wie date-fns', () => {
    for (let m = 0; m < 12; m++)
      for (let day = 1; day <= 28; day += 3) {
        const d = new Date(2026, m, day, (m * 3 + day) % 24, (day * 7) % 60, day % 60);
        for (const p of PATTERNS) expect(fmt(d, p), `${p} am ${d.toString()}`).toBe(format(d, p, { locale: de }));
      }
  });

  it('Beispiele', () => {
    const d = new Date(2026, 2, 2, 7, 5); // Mo, 2. März
    expect(fmt(d, 'EEEE, d. MMMM')).toBe('Montag, 2. März');
    expect(fmt(d, 'EEE, d. MMM')).toBe('Mo., 2. März');
    expect(fmt(new Date(2026, 0, 9), 'd. MMM')).toBe('9. Jan.');
    expect(fmt(d, 'HH:mm')).toBe('07:05');
    expect(dayKey(d)).toBe('2026-03-02');
  });
});
