import { describe, expect, it } from 'vitest';
import { linkLabel, safeLink } from './eventLink';

describe('Link zum Termin im Original', () => {
  it('nur https; javascript:, http: und Unsinn fallen weg', () => {
    expect(safeLink(' https://www.spielerplus.de/training/view?id=1 ')).toBe('https://www.spielerplus.de/training/view?id=1');
    expect(safeLink('javascript:alert(1)')).toBeUndefined();
    expect(safeLink('http://example.org/x')).toBeUndefined();
    expect(safeLink('kein link')).toBeUndefined();
    expect(safeLink(undefined)).toBeUndefined();
    expect(safeLink(`https://example.org/${'x'.repeat(600)}`)).toBeUndefined();
  });
  it('SpielerPlus beim Namen, sonst die Adresse', () => {
    expect(linkLabel('https://www.spielerplus.de/training/view?id=1')).toBe('Zu-/Absage in SpielerPlus');
    expect(linkLabel('https://verein.example.org/termin/5')).toBe('Öffnen auf verein.example.org');
  });
});
