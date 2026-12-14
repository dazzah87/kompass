import { describe, expect, it } from 'vitest';
import { contactPage, matchContact, SEARCH_FROM } from './contactFilter';
import { contactIcon, type Contact, type ContactKind } from './contacts';

let n = 0;
const c = (kind: ContactKind, name: string, more: Partial<Contact> = {}): Contact => ({
  id: String(++n), kind, name, phone: '030 1234', note: '', memberIds: [], hours: '', address: '', icon: '', openHours: [], phoneHours: [], website: '', fullName: '', ...more,
});

describe('Wichtige Nummern: Reiter und Suche', () => {
  it('Notfall steht getrennt und bleibt bei Reiter und Suche sichtbar', () => {
    const list = [c('emergency', 'Polizei', { phone: '110' }), c('doctor', 'Kinderarzt'), c('club', 'Trainer Fußball')];
    const p = contactPage(list, 'club', 'zzz');
    expect(p.sos.map((x) => x.name)).toEqual(['Polizei']);
    expect(p.cats).toEqual([['doctor', 1], ['club', 1]]);
    // Reiter „Verein“ ⇒ nur Verein; unter SEARCH_FROM gibt es kein Suchfeld, also versteckt „zzz“ nichts
    expect(p.groups.map(([k, l]) => [k, l.map((x) => x.name)])).toEqual([['club', ['Trainer Fußball']]]);
  });
  it('Reiter filtert, Anzahl je Kategorie, verschwundener Reiter ⇒ Alle', () => {
    const list = [c('doctor', 'Kinderarzt'), c('doctor', 'Zahnarzt'), c('office', 'Bürgeramt')];
    expect(contactPage(list, 'doctor', '').groups.map(([k, l]) => [k, l.length])).toEqual([['doctor', 2]]);
    expect(contactPage(list, 'all', '').cats).toEqual([['doctor', 2], ['office', 1]]);
    const gone = contactPage(list, 'club', '');
    expect(gone.cat).toBe('all');
    expect(gone.groups.map(([k]) => k)).toEqual(['doctor', 'office']);
  });
  it('nur eine Kategorie ⇒ keine Reiter', () => {
    expect(contactPage([c('doctor', 'A'), c('emergency', 'Polizei', { phone: '110' })], 'all', '').cats).toEqual([]);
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
    const x = c('club', 'Trainer', { fullName: 'Fußballverein Muster', note: 'Mittwochs Training', address: 'Sportplatz 1', phone: '0170 55 66 77' });
    expect(matchContact(x, 'fussball')).toBe(false); // ß bleibt ß
    expect(matchContact(x, 'fußball')).toBe(true);
    expect(matchContact(x, 'mittwochs sportplatz')).toBe(true);
    expect(matchContact(x, 'mittwochs freitags')).toBe(false);
    expect(matchContact(x, '556677')).toBe(true);
    expect(matchContact(x, '  ')).toBe(true);
  });
  it('neue Kategorien bekommen passende Symbole aus dem Namen', () => {
    expect(contactIcon({ icon: '', kind: 'office', name: 'Bürgeramt' })).toBe('🏛️');
    expect(contactIcon({ icon: '', kind: 'club', name: 'Trainer Handball' })).toBe('⚽');
    expect(contactIcon({ icon: '', kind: 'club', name: 'Musikschule' })).toBe('🎵');
    expect(contactIcon({ icon: '', kind: 'home', name: 'Schlüsseldienst' })).toBe('🔧');
    expect(contactIcon({ icon: '', kind: 'doctor', name: 'Ärztlicher Bereitschaftsdienst' })).toBe('🩺'); // nicht ⚽ (früher „reit“)
    expect(contactIcon({ icon: '', kind: 'home', name: 'Vermieter' })).toBe('🔧'); // nach Kategorie
  });
});
