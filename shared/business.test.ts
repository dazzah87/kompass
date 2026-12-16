import { describe, expect, it } from 'vitest';
import { alsoAway } from './away.ts';
import { isBusiness, isMeal, isTrip } from './business.ts';

const ev = (title: string, over: Partial<Parameters<typeof alsoAway>[0]> = {}) => ({
  id: title,
  title,
  origin: 'feed' as const,
  allDay: true,
  start: '2027-03-17',
  end: '2027-03-19',
  memberIds: ['m-2'],
  ...over,
});

describe('isBusiness', () => {
  it('erkennt die Stichwörter der Familie', () => {
    for (const t of [
      'Dienstreise Berlin',
      'Nutzer 2 Tagung',
      'DGP 2027',
      'Arbeitsessen Nutzer 2',
      'Jahrestagung',
      'Fachkongress Hamburg',
      'Fortbildung',
      'Konferenz',
      'dienstlich unterwegs',
    ])
      expect(isBusiness(ev(t)), t).toBe(true);
  });
  it('nicht bei ähnlichen Wörtern', () => {
    for (const t of ['Tagungsraum frei', 'Videokonferenz', 'Heilige Messe', 'Abendessen', 'Kita geschlossen', 'Urlaub', 'DGPS-Kurs'])
      expect(isBusiness(ev(t)), t).toBe(false);
  });
  it('Feiertage und Geburtstage nie', () => {
    expect(isBusiness(ev('Tagung', { origin: 'holiday' }))).toBe(false);
    expect(isBusiness(ev('Tagung', { origin: 'birthday' }))).toBe(false);
  });
});

describe('isTrip', () => {
  it('ganztägig oder ab 24 Std. = Reise, sonst nicht', () => {
    expect(isTrip(ev('Tagung'))).toBe(true);
    expect(isTrip(ev('Tagung', { allDay: false, start: '2027-03-17T07:00:00Z', end: '2027-03-18T17:00:00Z' }))).toBe(true);
    expect(isTrip(ev('Arbeitsessen', { allDay: false, start: '2027-03-17T18:00:00Z', end: '2027-03-17T21:00:00Z' }))).toBe(false);
    expect(isTrip(ev('Urlaub'))).toBe(false);
  });
  it('Essen', () => {
    expect(isMeal(ev('Arbeitsessen'))).toBe(true);
    expect(isMeal(ev('Tagung'))).toBe(false);
  });
});

describe('alsoAway', () => {
  const dinner = ev('Arbeitsessen', {
    id: 'd',
    allDay: false,
    start: '2027-03-18T18:00:00Z',
    end: '2027-03-18T21:00:00Z',
    memberIds: ['m-1'],
  });
  const parents = ['m-1', 'm-2'];
  it('anderer Elternteil auf Dienstreise an dem Tag', () => {
    expect(alsoAway(dinner, [dinner, ev('Tagung Leipzig')], parents, 'Europe/Berlin')).toEqual(['m-2']);
  });
  it('Reise endet am Vortag (Ende ausschließlich): nicht weg', () => {
    expect(alsoAway(dinner, [dinner, ev('Tagung', { end: '2027-03-18' })], parents, 'Europe/Berlin')).toEqual([]);
  });
  it('anderer dienstlicher Termin zur selben Zeit zählt, private Termine nicht', () => {
    const other = ev('Geschäftsessen', { id: 'o', allDay: false, start: '2027-03-18T19:00:00Z', end: '2027-03-18T20:00:00Z' });
    expect(alsoAway(dinner, [dinner, other], parents, 'Europe/Berlin')).toEqual(['m-2']);
    expect(alsoAway(dinner, [dinner, { ...other, title: 'Yoga' }], parents, 'Europe/Berlin')).toEqual([]);
  });
  it('nur für dienstliche Termine mit Uhrzeit und Person', () => {
    expect(alsoAway({ ...dinner, title: 'Elternabend' }, [ev('Tagung')], parents)).toEqual([]);
    expect(alsoAway({ ...dinner, memberIds: [] }, [ev('Tagung')], parents)).toEqual([]);
    expect(alsoAway(ev('Tagung', { id: 'x', memberIds: ['m-1'] }), [ev('Tagung')], parents)).toEqual([]);
  });
});

describe('Review-Befunde', () => {
  it('„Kita geschlossen (Fortbildung)“ ist ein Schließtag, keine Dienstreise', () => {
    const e = { title: 'Kita geschlossen (Fortbildung)', origin: 'local' as const, allDay: true, start: '2027-03-10', end: '2027-03-11' };
    expect(isBusiness(e)).toBe(false);
    expect(isTrip(e)).toBe(false);
    expect(isBusiness({ ...e, title: 'Fortbildung' })).toBe(true);
  });
  it('Besteck nur bei zusammengesetztem Essen, nicht bei der Stadt', () => {
    expect(isMeal({ title: 'Arbeitsessen' })).toBe(true);
    expect(isMeal({ title: 'Konferenz mit Abendessen' })).toBe(true);
    expect(isMeal({ title: 'Kongress in Essen' })).toBe(false);
  });
});
