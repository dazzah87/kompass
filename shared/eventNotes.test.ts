import { describe, expect, it } from 'vitest';
import { NOTES_MAX, plainNotes } from './eventNotes.ts';

describe('plainNotes', () => {
  it('leer bleibt leer', () => {
    expect(plainNotes(undefined)).toBe('');
    expect(plainNotes('  ')).toBe('');
  });
  it('Google-HTML wird zu Text mit Zeilenumbrüchen', () => {
    expect(plainNotes('Turnbeutel<br>Trinkflasche &amp; Snack<br/><a href="https://x.example">Link</a>')).toBe('Turnbeutel\nTrinkflasche & Snack\nLink');
    expect(plainNotes('<p>Eins</p><p>Zwei</p>')).toBe('Eins\nZwei');
  });
  it('reiner Text bleibt, wie er ist', () => {
    expect(plainNotes('Versichertenkarte\nmitbringen')).toBe('Versichertenkarte\nmitbringen');
  });
  it('sehr lange Notizen werden gekürzt', () => {
    expect(plainNotes('a'.repeat(5000))).toHaveLength(NOTES_MAX);
  });
});
