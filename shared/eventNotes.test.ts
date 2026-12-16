import { describe, expect, it } from 'vitest';
import { LONG_NOTES, NOTES_MAX, isLongNotes, plainNotes } from './eventNotes.ts';

describe('plainNotes', () => {
  it('leer bleibt leer', () => {
    expect(plainNotes(undefined)).toBe('');
    expect(plainNotes('  ')).toBe('');
  });
  it('Google-HTML wird zu Text mit Zeilenumbrüchen', () => {
    expect(plainNotes('Turnbeutel<br>Trinkflasche &amp; Snack<br/><a href="https://x.example">Link</a>')).toBe(
      'Turnbeutel\nTrinkflasche & Snack\nLink',
    );
    expect(plainNotes('<p>Eins</p><p>Zwei</p>')).toBe('Eins\nZwei');
  });
  it('reiner Text bleibt, wie er ist', () => {
    expect(plainNotes('Versichertenkarte\nmitbringen')).toBe('Versichertenkarte\nmitbringen');
  });
  it('sehr lange Notizen werden gekürzt', () => {
    expect(plainNotes('a'.repeat(5000))).toHaveLength(NOTES_MAX);
  });
});

describe('isLongNotes', () => {
  it('kurze Notiz bleibt schmal, lange wird breit', () => {
    expect(isLongNotes('')).toBe(false);
    expect(isLongNotes('Block C, Reihe 12\nAusweis mitbringen')).toBe(false);
    expect(isLongNotes('a'.repeat(LONG_NOTES - 1))).toBe(false);
    expect(isLongNotes('a'.repeat(LONG_NOTES))).toBe(true);
  });
});

describe('plainNotes: Nummern-Entities', () => {
  it('Google schickt Gedankenstriche und Apostrophe als &#…;', () => {
    expect(plainNotes('Treffpunkt 9&#8211;10 Uhr, Nutzer&#x27;s Haus')).toBe("Treffpunkt 9–10 Uhr, Nutzer's Haus");
  });
});
