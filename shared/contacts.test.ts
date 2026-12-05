import { describe, expect, it } from 'vitest';
import { cleanPhone, CONTACT_PRESETS, groupContacts, parseContact, telHref } from './contacts';

describe('Wichtige Nummern', () => {
  it('Telefonnummer: übliche Schreibweisen ja, Buchstaben/zu kurz nein; Anruf-Link nur Ziffern', () => {
    expect(cleanPhone('030 / 123 45-6')).toBe('030 / 123 45-6');
    expect(cleanPhone('+49 (30) 1234')).toBe('+49 (30) 1234');
    expect(cleanPhone('112')).toBe('112');
    expect(cleanPhone('12')).toBeNull();
    expect(cleanPhone('javascript:alert(1)')).toBeNull();
    expect(cleanPhone('0800 KOMPASS')).toBeNull();
    expect(telHref('+49 (30) 123/45-6')).toBe('tel:+4930123456');
  });
  it('Eingabe prüfen: Name, Nummer, Art; nur bekannte Personen; Teil-Änderung behält den Rest', () => {
    expect(parseContact({ name: 'Kinderarzt', phone: '030 1234', kind: 'doctor', memberIds: ['m1', 'weg', 'm1'] }, ['m1']))
      .toEqual({ kind: 'doctor', name: 'Kinderarzt', phone: '030 1234', note: '', memberIds: ['m1'] });
    expect(parseContact({ name: '', phone: '112' }, [])).toMatch(/Namen/);
    expect(parseContact({ name: 'X', phone: 'abc' }, [])).toMatch(/Telefonnummer/);
    expect(parseContact({ name: 'X', phone: '112', kind: 'hacker' }, [])).toMatch(/Art/);
    const prev = { id: 'c', kind: 'school' as const, name: 'Schule', phone: '030 99', note: 'Sekretariat', memberIds: [] };
    expect(parseContact({ note: 'bis 13 Uhr' }, [], prev)).toMatchObject({ name: 'Schule', phone: '030 99', note: 'bis 13 Uhr' });
  });
  it('Vorgaben gültig; Gruppen: Notfall zuerst, sonst alphabetisch, leere weg', () => {
    for (const p of CONTACT_PRESETS) expect(parseContact(p, [])).toEqual(p);
    const list = [
      { id: '1', kind: 'doctor' as const, name: 'Zahnärztin', phone: '111', note: '', memberIds: [] },
      { id: '2', kind: 'emergency' as const, name: 'Notruf', phone: '112', note: '', memberIds: [] },
      { id: '3', kind: 'doctor' as const, name: 'Augenarzt', phone: '222', note: '', memberIds: [] },
    ];
    expect(groupContacts(list).map(([k, l]) => [k, l.map((c) => c.id)])).toEqual([['emergency', ['2']], ['doctor', ['3', '1']]]);
  });
});
