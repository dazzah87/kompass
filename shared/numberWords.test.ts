import { describe, expect, it } from 'vitest';
import { numberWord, spellNumbers, timeWords } from './numberWords.ts';

describe('Zahlen als Wörter (gegen „Homograph“ bei Apples deutschen Stimmen)', () => {
  it('0–999', () => {
    expect([0, 1, 7, 12, 16, 17, 20, 21, 30, 45, 99].map(numberWord)).toEqual([
      'null',
      'eins',
      'sieben',
      'zwölf',
      'sechzehn',
      'siebzehn',
      'zwanzig',
      'einundzwanzig',
      'dreißig',
      'fünfundvierzig',
      'neunundneunzig',
    ]);
    expect(numberWord(100)).toBe('einhundert');
    expect(numberWord(101)).toBe('einhunderteins');
    expect(numberWord(250)).toBe('zweihundertfünfzig');
    expect(numberWord(1000)).toBe('1000');
  });
  it('Uhrzeiten', () => {
    expect(timeWords('07:30')).toBe('sieben Uhr dreißig');
    expect(timeWords('08:00')).toBe('acht Uhr');
    expect(timeWords('01:00')).toBe('ein Uhr');
    expect(timeWords('18:05')).toBe('achtzehn Uhr fünf');
  });
  it('ganzer Text: keine Ziffern mehr', () => {
    expect(spellNumbers('Noch 3-mal schlafen. 10 Minuten lesen um 7:30')).toBe(
      'Noch dreimal schlafen. zehn Minuten lesen um sieben Uhr dreißig',
    );
    expect(spellNumbers('Zimmer aufräumen')).toBe('Zimmer aufräumen');
  });
});
