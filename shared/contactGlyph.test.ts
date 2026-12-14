import { describe, expect, it } from 'vitest';
import { contactGlyph, emergencyEmoji, KIND_GLYPH } from './contactGlyph';
import { CONTACT_KINDS, CONTACT_PRESETS, type ContactKind } from './contacts';

const g = (kind: ContactKind, name: string) => contactGlyph({ kind, name });

describe('Symbole der Wichtigen Nummern', () => {
  it('Notrufe unterscheidbar (Polizei ≠ Feuerwehr ≠ Rettung ≠ Gift ≠ Apotheke)', () => {
    expect(g('emergency', 'Polizei')).toBe('shield');
    expect(g('emergency', 'Feuerwehr & Notarzt')).toBe('flame');
    expect(g('emergency', 'Rettungsdienst')).toBe('ambulance');
    expect(g('emergency', 'Giftnotruf')).toBe('flask');
    expect(g('emergency', 'Apotheken-Notdienst')).toBe('pill');
    expect(g('emergency', 'Frauenhaus')).toBe('siren'); // nach Kategorie
    const presets = CONTACT_PRESETS.map((p) => contactGlyph(p));
    expect(new Set(presets).size).toBe(presets.length);
  });
  it('aus dem Namen, sonst nach Kategorie', () => {
    expect(g('doctor', 'Zahnärztin')).toBe('smile');
    expect(g('doctor', 'Kinderarzt')).toBe('heart');
    expect(g('doctor', 'Tierarzt')).toBe('paw');
    expect(g('doctor', 'Ärztlicher Bereitschaftsdienst')).toBe('ambulance');
    expect(g('doctor', 'Dr. Muster')).toBe('stethoscope');
    expect(g('school', 'Kita Sonnenschein')).toBe('baby');
    expect(g('other', 'Musikschule')).toBe('music');
    expect(g('other', 'Trainer Handball')).toBe('trophy');
    expect(g('office', 'Bürgeramt')).toBe('landmark');
    expect(g('other', 'Schlüsseldienst')).toBe('key');
    expect(g('other', 'Hausverwaltung')).toBe('house');
    expect(g('other', 'Babysitterin')).toBe('contact');
  });
  it('Notfall-Kacheln: Emoji aus dem Namen, sonst Sirene', () => {
    expect(emergencyEmoji('Polizei')).toBe('🚓');
    expect(emergencyEmoji('Feuerwehr & Notarzt')).toBe('🚒');
    expect(emergencyEmoji('Apotheken-Notdienst')).toBe('💊');
    expect(emergencyEmoji('Ärztlicher Bereitschaftsdienst')).toBe('🚑');
    expect(emergencyEmoji('Giftnotruf')).toBe('🧪');
    expect(emergencyEmoji('Notruf Ausland')).toBe('🚨');
  });
  it('jede Kategorie hat ein eigenes Symbol', () => {
    expect(new Set(CONTACT_KINDS.map((k) => KIND_GLYPH[k])).size).toBe(CONTACT_KINDS.length);
  });
});
