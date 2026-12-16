import { describe, expect, it } from 'vitest';
import { formatPhone } from './phone';

describe('formatPhone', () => {
  it('setzt die Vorwahl ab', () => {
    expect(formatPhone('03322000000')).toBe('03322 000000');
    expect(formatPhone('03019240')).toBe('030 19240');
    expect(formatPhone('0891234567')).toBe('089 1234567');
    expect(formatPhone('0331123456')).toBe('0331 123456');
    expect(formatPhone('0911765432')).toBe('0911 765432');
    expect(formatPhone('08000022833')).toBe('0800 0022833');
    expect(formatPhone('0228123456')).toBe('0228 123456'); // dreistellig, endet nicht auf 1
    expect(formatPhone('0345123456')).toBe('0345 123456');
    expect(formatPhone('06221123456')).toBe('06221 123456');
  });
  it('Mobilfunk', () => {
    expect(formatPhone('01701234567')).toBe('0170 1234567');
    expect(formatPhone('015112345678')).toBe('01511 2345678');
  });
  it('international mit +49', () => {
    expect(formatPhone('+493322000000')).toBe('+49 3322 000000');
    expect(formatPhone('00493019240')).toBe('+49 30 19240');
  });
  it('lässt Kurzwahlen, Gegliedertes und Fremdes unverändert', () => {
    for (const s of [
      '110',
      '112',
      '22833',
      '116117',
      '030 19240',
      '0800 00 22833',
      '0331/123456',
      '0331-123456',
      '+43123456789',
      'Zentrale',
    ])
      expect(formatPhone(s)).toBe(s);
  });
  it('schneidet Leerraum ab', () => {
    expect(formatPhone(' 03322000000 ')).toBe('03322 000000');
  });
});
