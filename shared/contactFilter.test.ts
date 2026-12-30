import { describe, expect, it } from 'vitest';
import { contactPage, matchContact, SEARCH_FROM } from './contactFilter';
import { emptyWeek } from './contactHours';
import type { Contact, ContactKind } from './contacts';

let n = 0;
const c = (kind: ContactKind, name: string, more: Partial<Contact> = {}): Contact => ({
  id: String(++n),
  kind,
  name,
  phone: '030 1234',
  note: '',
  memberIds: [],
  hours: '',
  address: '',
  icon: '',
  openHours: [],
  phoneHours: [],
  website: '',
  fullName: '',
  ...more,
});

describe('Wichtige Nummern: Reiter und Suche', () => {
  it('Notfall ist der Reiter „Im Notfall“ hinten; „Weitere“ nur, wenn belegt', () => {
    const list = [c('emergency', 'Polizei', { phone: '110' }), c('doctor', 'Kinderarzt'), c('other', 'Trainer Fußball')];
    const p = contactPage(list, 'all', '');
    expect(p.cats).toEqual([
      ['doctor', 1],
      ['school', 0],
      ['office', 0],
      ['emergency', 1],
      ['other', 1],
    ]);
    expect(p.groups.map(([k]) => k)).toEqual(['doctor', 'emergency', 'other']);
    expect(p.total).toBe(3);
    expect(contactPage(list, 'emergency', '').groups.map(([k, l]) => [k, l.map((x) => x.name)])).toEqual([['emergency', ['Polizei']]]);
    expect(contactPage(list.slice(0, 2), 'all', '').cats.map(([k]) => k)).toEqual(['doctor', 'school', 'office', 'emergency']);
    expect(contactPage(list.slice(0, 2), 'other', '').cat).toBe('all'); // leeres „Weitere“ gibt es nicht als Reiter
  });
  it('Reiter filtert; alle Kategorien als Reiter, auch leere (mit 0); leerer Reiter bleibt gewählt, zeigt nichts', () => {
    const list = [c('doctor', 'Kinderarzt'), c('doctor', 'Zahnarzt'), c('office', 'Bürgeramt')];
    expect(contactPage(list, 'doctor', '').groups.map(([k, l]) => [k, l.length])).toEqual([['doctor', 2]]);
    expect(contactPage(list, 'all', '').cats.map(([k, n]) => `${k}:${n}`)).toEqual(['doctor:2', 'school:0', 'office:1', 'emergency:0']);
    const empty = contactPage(list, 'school', '');
    expect(empty.cat).toBe('school');
    expect(empty.groups).toEqual([]);
    expect(contactPage([], 'all', '').cats).toHaveLength(4);
  });
  it('Suche erst ab SEARCH_FROM Einträgen (ohne Notfall)', () => {
    const few = Array.from({ length: SEARCH_FROM - 1 }, (_, i) => c('doctor', `Praxis ${i}`));
    expect(contactPage(few, 'all', 'xyz').search).toBe(false);
    expect(contactPage(few, 'all', 'xyz').groups[0]![1]).toHaveLength(SEARCH_FROM - 1); // ohne Suchfeld wird nichts versteckt
    const many = [...few, c('office', 'Bürgeramt Mitte')];
    const p = contactPage(many, 'all', 'burger');
    expect(p.search).toBe(true);
    expect(p.groups.map(([k, l]) => [k, l.map((x) => x.name)])).toEqual([['office', ['Bürgeramt Mitte']]]);
  });
  it('findet Name, ausführlichen Namen, Notiz, Adresse und Nummer; jedes Wort muss passen', () => {
    const x = c('other', 'Trainer', {
      fullName: 'Fußballverein Muster',
      note: 'Mittwochs Training',
      address: 'Sportplatz 1',
      phone: '0170 55 66 77',
    });
    expect(matchContact(x, 'fussball')).toBe(true); // ß = ss, wie in der Suche oben
    expect(matchContact(x, 'fußball')).toBe(true);
    expect(matchContact(x, 'mittwochs sportplatz')).toBe(true);
    expect(matchContact(x, 'mittwochs freitags')).toBe(false);
    expect(matchContact(x, '556677')).toBe(true);
    expect(matchContact(x, '  ')).toBe(true);
  });
});

describe('Schnellfilter „Jetzt offen“', () => {
  const week = (a: string, b: string) => emptyWeek().map((d, i) => (i < 5 ? { ...d, slots: [[a, b]] as [string, string][] } : d));
  const list = [
    c('emergency', 'Polizei', { phone: '110' }),
    c('doctor', 'Hausarzt', { openHours: week('08:00', '12:00') }),
    c('doctor', 'Zahnarzt', { openHours: week('14:00', '18:00') }),
    c('doctor', 'Bereitschaft'),
    c('school', 'Kita', { openHours: week('07:00', '16:00') }),
  ];
  const tue10 = new Date(2026, 11, 15, 10, 0);
  it('zählt und zeigt nur, was jetzt offen hat – Notfall bleibt', () => {
    const p = contactPage(list, 'all', '', tue10, true);
    expect(p.openNow).toBe(2); // Notruf bleibt in der Liste, zählt aber nicht
    expect(p.groups.flatMap(([, l]) => l.map((x) => x.name))).toEqual(['Hausarzt', 'Kita', 'Polizei']); // Notruf bleibt
  });
  it('aus ⇒ alle; Samstag ⇒ nichts offen', () => {
    expect(contactPage(list, 'all', '', tue10).groups.flatMap(([, l]) => l)).toHaveLength(5);
    expect(contactPage(list, 'all', '', new Date(2026, 11, 19, 10), true).groups.map(([k]) => k)).toEqual(['emergency']);
    expect(contactPage(list, 'all', '', new Date(2026, 11, 19, 10)).openNow).toBe(0); // nur der Notruf
  });
  it('mit Reiter kombinierbar', () => {
    expect(contactPage(list, 'school', '', tue10, true).groups.flatMap(([, l]) => l.map((x) => x.name))).toEqual(['Kita']);
  });
  it('Zahlen an den Reitern folgen dem Schnellfilter – wie die Überschriften der Liste', () => {
    const p = contactPage(list, 'all', '', tue10, true);
    expect(p.cats).toEqual([
      ['doctor', 1],
      ['school', 1],
      ['office', 0],
      ['emergency', 1],
    ]);
    expect(p.total).toBe(3);
    expect(contactPage(list, 'all', '', tue10).cats.find(([k]) => k === 'doctor')).toEqual(['doctor', 3]);
  });
  it('Zahl am Filter passt zum gewählten Reiter (nicht alle Kategorien zusammen)', () => {
    expect(contactPage(list, 'doctor', '', tue10).openNow).toBe(1); // nur der Hausarzt
    expect(contactPage(list, 'school', '', tue10, true).openNow).toBe(1);
    expect(contactPage(list, 'emergency', '', tue10).openNow).toBe(0);
  });
});
