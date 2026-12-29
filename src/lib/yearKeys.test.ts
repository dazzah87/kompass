import { describe, expect, it } from 'vitest';
import { yearKeyDay } from './yearKeys';

const go = (key: string, day: string) => yearKeyDay(key, day, '2027-01-01', '2027-12-31');

describe('Jahr mit der Tastatur', () => {
  it('Pfeile: Tag und Woche, auch über die Monatsgrenze', () => {
    expect(go('ArrowRight', '2027-02-28')).toBe('2027-03-01');
    expect(go('ArrowLeft', '2027-03-01')).toBe('2027-02-28');
    expect(go('ArrowDown', '2027-03-28')).toBe('2027-04-04');
    expect(go('ArrowUp', '2027-03-03')).toBe('2027-02-24');
  });
  it('Pos1 und Ende: Anfang und Ende des Monats', () => {
    expect(go('Home', '2027-02-14')).toBe('2027-02-01');
    expect(go('End', '2027-02-14')).toBe('2027-02-28');
    expect(go('End', '2027-12-31')).toBe('2027-12-31');
  });
  it('am Rand des Jahres bleibt der Tag stehen, andere Tasten gehören nicht dazu', () => {
    expect(go('ArrowLeft', '2027-01-01')).toBeNull();
    expect(go('ArrowDown', '2027-12-28')).toBeNull();
    expect(go('a', '2027-05-05')).toBeNull();
  });
});
