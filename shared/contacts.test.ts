import { describe, expect, it } from 'vitest';
import { cleanPhone, cleanWebsite, CONTACT_PRESETS, contactIcon, detailName, emergencyGuide, groupContacts, hasDetails, parseContact, websiteLabel, type Contact } from './contacts';
import { emptyWeek } from './contactHours';

const base = { note: '', memberIds: [], hours: '', address: '', icon: '', openHours: [], phoneHours: [], website: '', fullName: '' };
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
  it('Eingabe prüfen: Name, Nummer, Art; „Für wen?“ wird geleert (gibt es nicht mehr); Teil-Änderung behält den Rest', () => {
    expect(parseContact({ name: 'Kinderarzt', phone: '030 1234', kind: 'doctor', memberIds: ['m1', 'weg', 'm1'] }))
      .toEqual({ kind: 'doctor', name: 'Kinderarzt', phone: '030 1234', memberIds: [], ...{ note: '', hours: '', address: '', icon: '', openHours: [], phoneHours: [], website: '', fullName: '' } });
    expect(parseContact({ name: '', phone: '112' })).toMatch(/Namen/);
    expect(parseContact({ name: 'X', phone: 'abc' })).toMatch(/Telefonnummer/);
    expect(parseContact({ name: 'X', phone: '112', kind: 'hacker' })).toMatch(/Art/);
    const prev: Contact = { ...c('c', 'school', 'Schule', '030 99'), note: 'Sekretariat', hours: 'Mo–Fr 7:30–13 Uhr', address: 'Musterweg 1' };
    expect(parseContact({ note: 'bis 13 Uhr' }, prev)).toMatchObject({ name: 'Schule', phone: '030 99', note: 'bis 13 Uhr', hours: 'Mo–Fr 7:30–13 Uhr', address: 'Musterweg 1' });
  });
  it('Sprechzeiten und Adresse: mehrzeilig, gesäubert, begrenzt', () => {
    const r = parseContact({ name: 'Praxis', phone: '030 1', hours: 'Mo–Fr 8–12 Uhr\r\nDi + Do 15–18 Uhr\u202e', address: 'Musterstraße 1\n12345 Musterstadt' });
    expect(r).toMatchObject({ hours: 'Mo–Fr 8–12 Uhr\nDi + Do 15–18 Uhr', address: 'Musterstraße 1\n12345 Musterstadt' });
    expect((parseContact({ name: 'P', phone: '030 1', hours: 'x'.repeat(500) }) as Contact).hours).toHaveLength(300);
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
    expect(parseContact({ name: 'X', phone: '112', icon: '🚒' })).toMatchObject({ icon: '🚒' });
    expect(parseContact({ name: 'X', phone: '112', icon: '<b>' })).toMatch(/Symbol/);
    const presets = CONTACT_PRESETS.map((p) => contactIcon(p));
    expect(new Set(presets).size).toBe(presets.length); // jede Vorgabe eigenes Symbol
  });
  it('Vorgaben gültig; Gruppen: Notfall zuerst, sonst alphabetisch, leere weg', () => {
    for (const p of CONTACT_PRESETS) expect(parseContact(p)).toEqual(p);
    const list = [c('1', 'doctor', 'Zahnärztin', '111'), c('2', 'emergency', 'Notruf', '112'), c('3', 'doctor', 'Augenarzt', '222')];
    expect(groupContacts(list).map(([k, l]) => [k, l.map((x) => x.id)])).toEqual([['emergency', ['2']], ['doctor', ['3', '1']]]);
  });
  it('Vorschlag Apotheken-Notdienst: 💊, Handy-Kurzwahl als Notiz, Link zur Notdienstsuche, im Notfall nach den Notrufen', () => {
    const p = CONTACT_PRESETS.find((x) => x.name === 'Apotheken-Notdienst')!;
    expect(contactIcon(p)).toBe('💊');
    expect(p.note).toContain('22833');
    expect(websiteLabel(p.website)).toBe('aponet.de/notdienstsuche');
    const a = { ...p, id: 'a' };
    expect(hasDetails(a)).toBe(true);
    const list = [a, c('b', 'emergency', 'Feuerwehr & Notarzt', '112'), c('d', 'emergency', 'Polizei', '110')];
    expect(groupContacts(list)[0]![1].map((x) => x.id)).toEqual(['d', 'b', 'a']);
  });
  it('Webseite: nur http(s), ohne Schema ⇒ https; javascript:, Zugangsdaten, Unsinn ⇒ abgelehnt', () => {
    expect(cleanWebsite('praxis-muster.de')).toBe('https://praxis-muster.de/');
    expect(cleanWebsite('http://www.praxis.de/team')).toBe('http://www.praxis.de/team');
    expect(cleanWebsite('')).toBe('');
    expect(cleanWebsite('praxis.de:8080')).toBe('https://praxis.de:8080/');
    for (const x of ['javascript:alert(1)', 'data:text/html,x', 'https://a:b@praxis.de', 'praxis', 'ftp://praxis.de', 'pra xis.de']) expect(cleanWebsite(x), x).toBeNull();
    expect(websiteLabel('https://www.praxis.de/')).toBe('praxis.de');
    expect(parseContact({ name: 'P', phone: '030 1', website: 'javascript:alert(1)' })).toMatch(/Webseite/);
    expect(parseContact({ name: 'P', phone: '030 1', website: 'praxis.de' })).toMatchObject({ website: 'https://praxis.de/' });
  });
  it('Sprechzeiten je Tag: geprüft übernommen, Fehler mit Namen; Teil-Änderung behält sie', () => {
    const w = emptyWeek(); w[4]!.slots = [['08:00', '11:30']];
    const r = parseContact({ name: 'P', phone: '030 1', openHours: w }) as Contact;
    expect(r.openHours[4]!.slots).toEqual([['08:00', '11:30']]);
    expect(parseContact({ name: 'P', phone: '030 1', phoneHours: [1] })).toMatch(/Telefonsprechstunde/);
    expect(parseContact({ note: 'x' }, { ...r, id: 'c' })).toMatchObject({ openHours: r.openHours });
  });
  it('ausführlicher Name nur für die Details; leer ⇒ kurzer Name', () => {
    const r = parseContact({ name: 'Hausarztpraxis', phone: '030 1', fullName: ' Hausarztpraxis Dr. Muster\n& Partner ' }) as Contact;
    expect(r.fullName).toBe('Hausarztpraxis Dr. Muster & Partner');
    expect(detailName(r)).toBe('Hausarztpraxis Dr. Muster & Partner');
    expect(detailName({ name: 'Polizei', fullName: '' })).toBe('Polizei');
    expect(parseContact({ note: 'x' }, { ...r, id: 'c' })).toMatchObject({ fullName: r.fullName });
  });
  it('Details: nur mit mehr als Name und Nummer; Notfall nach Nummer (Polizei vor Feuerwehr)', () => {
    const p = c('1', 'emergency', 'Giftnotruf', '030 19240');
    expect(hasDetails(p)).toBe(false);
    // 112 und 110 haben immer Details: die 5 W-Fragen (auch anders geschrieben)
    expect(hasDetails(c('2', 'emergency', 'Polizei', '110'))).toBe(true);
    expect(emergencyGuide({ phone: '1 1 2' })?.map(([q]) => q)).toEqual(['Wo ist es passiert?', 'Was ist passiert?', 'Wie viele sind betroffen?', 'Welche Verletzungen oder Beschwerden?', 'Warten auf Rückfragen!']);
    expect(emergencyGuide({ phone: '110' })?.[3]?.[0]).toBe('Wer ist beteiligt?');
    expect(emergencyGuide({ phone: '116 117' })).toBeNull();
    expect(hasDetails({ ...p, website: 'https://x.de/' })).toBe(true);
    const w = emptyWeek(); w[0]!.note = 'nach Vereinbarung';
    expect(hasDetails({ ...p, openHours: w })).toBe(true);
    const list = [p, c('b', 'emergency', 'Feuerwehr & Notarzt', '112'), c('c', 'emergency', 'Ärztl. Bereitschaft', '116 117'), c('d', 'emergency', 'Polizei', '110')];
    expect(groupContacts(list)[0]![1].map((x) => x.phone)).toEqual(['110', '112', '116 117', '030 19240']);
  });
});
