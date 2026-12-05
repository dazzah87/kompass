import { describe, expect, it } from 'vitest';
import { cleanPhone, CONTACT_PRESETS, contactIcon, groupContacts, parseContact, type Contact } from './contacts';

const base = { note: '', memberIds: [], hours: '', address: '', icon: '' };
const c = (id: string, kind: Contact['kind'], name: string, phone: string): Contact => ({ id, kind, name, phone, ...base });

describe('Wichtige Nummern', () => {
  it('Telefonnummer: übliche Schreibweisen ja, Buchstaben/zu kurz nein', () => {
    expect(cleanPhone('030 / 123 45-6')).toBe('030 / 123 45-6');
    expect(cleanPhone('+49 (30) 1234')).toBe('+49 (30) 1234');
    expect(cleanPhone('112')).toBe('112');
    expect(cleanPhone('12')).toBeNull();
    expect(cleanPhone('javascript:alert(1)')).toBeNull();
    expect(cleanPhone('0800 KOMPASS')).toBeNull();
  });
  it('Eingabe prüfen: Name, Nummer, Art; nur bekannte Personen; Teil-Änderung behält den Rest', () => {
    expect(parseContact({ name: 'Kinderarzt', phone: '030 1234', kind: 'doctor', memberIds: ['m1', 'weg', 'm1'] }, ['m1']))
      .toEqual({ kind: 'doctor', name: 'Kinderarzt', phone: '030 1234', memberIds: ['m1'], ...{ note: '', hours: '', address: '', icon: '' } });
    expect(parseContact({ name: '', phone: '112' }, [])).toMatch(/Namen/);
    expect(parseContact({ name: 'X', phone: 'abc' }, [])).toMatch(/Telefonnummer/);
    expect(parseContact({ name: 'X', phone: '112', kind: 'hacker' }, [])).toMatch(/Art/);
    const prev: Contact = { ...c('c', 'school', 'Schule', '030 99'), note: 'Sekretariat', hours: 'Mo–Fr 7:30–13 Uhr', address: 'Musterweg 1' };
    expect(parseContact({ note: 'bis 13 Uhr' }, [], prev)).toMatchObject({ name: 'Schule', phone: '030 99', note: 'bis 13 Uhr', hours: 'Mo–Fr 7:30–13 Uhr', address: 'Musterweg 1' });
  });
  it('Sprechzeiten und Adresse: mehrzeilig, gesäubert, begrenzt', () => {
    const r = parseContact({ name: 'Praxis', phone: '030 1', hours: 'Mo–Fr 8–12 Uhr\r\nDi + Do 15–18 Uhr\u202e', address: 'Musterstraße 1\n12345 Musterstadt' }, []);
    expect(r).toMatchObject({ hours: 'Mo–Fr 8–12 Uhr\nDi + Do 15–18 Uhr', address: 'Musterstraße 1\n12345 Musterstadt' });
    expect((parseContact({ name: 'P', phone: '030 1', hours: 'x'.repeat(500) }, []) as Contact).hours).toHaveLength(300);
  });
  it('Symbol: Polizei, Feuerwehr, Rettungsdienst unterschiedlich; eigenes Symbol gewinnt; nur erlaubte', () => {
    expect(contactIcon(c('1', 'emergency', 'Polizei', '110'))).toBe('🚓');
    expect(contactIcon(c('2', 'emergency', 'Feuerwehr & Rettungsdienst', '112'))).toBe('🚒');
    expect(contactIcon(c('3', 'emergency', 'Notruf (Feuerwehr, Rettungsdienst)', '112'))).toBe('🚒'); // alter Vorschlag
    expect(contactIcon(c('4', 'emergency', 'Rettungsdienst', '112'))).toBe('🚑');
    expect(contactIcon(c('5', 'emergency', 'Giftnotruf', '030 19240'))).toBe('☠️');
    expect(contactIcon(c('6', 'doctor', 'Zahnärztin', '1234'))).toBe('🦷');
    expect(contactIcon(c('7', 'doctor', 'Dr. Muster', '1234'))).toBe('🩺');
    expect(contactIcon(c('8', 'school', 'Kita Sonnenschein', '1234'))).toBe('🧸');
    expect(contactIcon({ ...c('9', 'other', 'Polizei', '110'), icon: '🏠' })).toBe('🏠');
    expect(parseContact({ name: 'X', phone: '112', icon: '🚒' }, [])).toMatchObject({ icon: '🚒' });
    expect(parseContact({ name: 'X', phone: '112', icon: '<b>' }, [])).toMatch(/Symbol/);
    const presets = CONTACT_PRESETS.map((p) => contactIcon(p));
    expect(new Set(presets).size).toBe(presets.length); // jede Vorgabe eigenes Symbol
  });
  it('Vorgaben gültig; Gruppen: Notfall zuerst, sonst alphabetisch, leere weg', () => {
    for (const p of CONTACT_PRESETS) expect(parseContact(p, [])).toEqual(p);
    const list = [c('1', 'doctor', 'Zahnärztin', '111'), c('2', 'emergency', 'Notruf', '112'), c('3', 'doctor', 'Augenarzt', '222')];
    expect(groupContacts(list).map(([k, l]) => [k, l.map((x) => x.id)])).toEqual([['emergency', ['2']], ['doctor', ['3', '1']]]);
  });
});
