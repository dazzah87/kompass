import { describe, expect, it } from 'vitest';
import { bridges, careBlocks, lastKitaDay, daysOf, isKitaClosed, isShared, isVacation, monthsFrom, planDays, schoolBlocks, trips, vacationUsed } from './vacation';

type E = Parameters<typeof planDays>[0][number];
const ev = (over: Partial<E>): E => ({ title: 'X', start: '2027-05-01', end: '2027-05-02', allDay: true, origin: 'local', memberIds: [], ...over });
const holiday = (day: string, title: string): E => ev({ title: `🎉 ${title}`, start: day, end: addOne(day), origin: 'holiday', calendarName: 'Gesetzlicher Feiertag' });
const ferien = (start: string, endExcl: string, title = 'Pfingstferien'): E => ev({ title: `🎒 ${title}`, start, end: endExcl, origin: 'holiday', calendarName: 'Schulferien' });
function addOne(d: string) { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); }

describe('Urlaub erkennen', () => {
  it('eigener Termin mit Häkchen oder Ganztags-Termin mit „Urlaub“ im Titel – nicht Feiertage/Geburtstage', () => {
    expect(isVacation(ev({ local: { vacation: true } as never }))).toBe(true);
    expect(isVacation(ev({ title: 'Urlaub Ostsee', origin: 'remote' }))).toBe(true);
    expect(isVacation(ev({ title: 'Urlaub Ostsee', allDay: false }))).toBe(false);
    expect(isVacation(ev({ title: 'Urlaubstag (Feiertag)', origin: 'holiday' }))).toBe(false);
    expect(isVacation(ev({ title: 'Zahnarzt' }))).toBe(false);
  });
  it('„frei“ im Titel eines Ganztags-Termins für eine Person zählt als Urlaub – nicht Kita/Schule, nicht ohne Person, nicht „Freitag“', () => {
    expect(isVacation(ev({ title: 'Nutzer 1 frei', memberIds: ['a'], origin: 'remote' }))).toBe(true);
    expect(isVacation(ev({ title: 'Frei', memberIds: ['a'] }))).toBe(true);
    expect(isVacation(ev({ title: 'frei (Überstunden)', memberIds: ['a'] }))).toBe(true);
    expect(isVacation(ev({ title: 'Frei', memberIds: [] }))).toBe(false);
    expect(isVacation(ev({ title: 'Kita frei', memberIds: ['k'] }))).toBe(false);
    expect(isVacation(ev({ title: 'schulfrei', memberIds: ['k'] }))).toBe(false);
    expect(isVacation(ev({ title: 'Freitagsrunde', memberIds: ['a'] }))).toBe(false);
    expect(isVacation(ev({ title: 'Museum – Eintritt frei', memberIds: ['a'] }))).toBe(false);
    expect(isVacation(ev({ title: 'Hort frei', memberIds: ['k'] }))).toBe(false);
    expect(isVacation(ev({ title: 'Nutzer 1 frei', memberIds: ['a'], allDay: false }))).toBe(false);
  });
  it('Kita geschlossen: Ganztags-Termin mit Kita und geschlossen/Schließzeit/Betriebsferien – kein Urlaub', () => {
    for (const t of ['Kita geschlossen', 'Kita Schließzeit', 'Betriebsferien Kita', 'Kita zu']) {
      expect(isKitaClosed(ev({ title: t }))).toBe(true);
      expect(isVacation(ev({ title: `${t} Urlaub` }))).toBe(false);
    }
    expect(isKitaClosed(ev({ title: 'Kita-Fest' }))).toBe(false);
    expect(isKitaClosed(ev({ title: 'Kita: Ausflug zu den Bauern' }))).toBe(false); // „zu“ als Richtung
    expect(isKitaClosed(ev({ title: 'Kinderkrippe geschlossen' }))).toBe(true);
    expect(isKitaClosed(ev({ title: 'Hort geschlossen' }))).toBe(true);
    expect(isKitaClosed(ev({ title: 'Shorts kaufen – Laden geschlossen' }))).toBe(false); // „hort“ mitten im Wort
    expect(isKitaClosed(ev({ title: 'Kita geschlossen', allDay: false }))).toBe(false);
  });
  it('Kita-Schließzeiten als Abschnitte (statt Schulferien)', () => {
    const days = planDays([ferien('2027-07-08', '2027-08-21', 'Sommerferien'), ev({ title: 'Kita geschlossen', start: '2027-07-05', end: '2027-07-26' })], '2027-07-01', '2027-08-31');
    expect(schoolBlocks(days, 'kita').map((b) => [b.name, b.from, b.to, b.workdays])).toEqual([['Kita geschlossen', '2027-07-05', '2027-07-25', 15]]);
    expect(schoolBlocks(days).map((b) => b.name)).toEqual(['Sommerferien']);
  });
  it('gemeinsam: ganze Familie oder mindestens zwei Personen', () => {
    expect(isShared({ memberIds: [] })).toBe(true);
    expect(isShared({ memberIds: ['a', 'b'] })).toBe(true);
    expect(isShared({ memberIds: ['a'] })).toBe(false);
  });
  it('Tage eines Termins: ganztags Ende ausschließlich; mit Uhrzeit jeder berührte Tag', () => {
    expect(daysOf({ start: '2027-05-01', end: '2027-05-04', allDay: true })).toEqual(['2027-05-01', '2027-05-02', '2027-05-03']);
    expect(daysOf({ start: '2027-05-01T08:00:00Z', end: '2027-05-02T10:00:00Z', allDay: false })).toEqual(['2027-05-01', '2027-05-02']);
    // Mit Uhrzeit zählt der Ortstag (Berlin): Abflug 0:30 Uhr am 10.7. ist in Weltzeit noch der 9.7.; Ende um Mitternacht zählt nicht mit
    expect(daysOf({ start: '2027-07-09T22:30:00Z', end: '2027-07-10T08:00:00Z', allDay: false })).toEqual(['2027-07-10']);
    expect(daysOf({ start: '2027-07-10T08:00:00Z', end: '2027-07-11T22:00:00Z', allDay: false })).toEqual(['2027-07-10', '2027-07-11']);
  });
});

describe('Jahresüberblick', () => {
  it('Tag kennt Wochenende, Feiertag, Ferien, Urlaub, Geburtstag', () => {
    const days = planDays([
      holiday('2027-05-06', 'Christi Himmelfahrt'), ferien('2027-05-18', '2027-05-22'),
      ev({ title: 'Urlaub', start: '2027-05-19', end: '2027-05-21', local: { vacation: true } as never, memberIds: ['a'] }),
      ev({ title: '🎂 Nutzer 1 wird 9', start: '2027-05-20', end: '2027-05-21', origin: 'birthday' }),
      ev({ title: 'Zahnarzt', start: '2027-05-20', end: '2027-05-21' }),
    ], '2027-05-01', '2027-05-31');
    expect(days.size).toBe(31);
    expect(days.get('2027-05-01')!.weekend).toBe(true); // Samstag
    expect(days.get('2027-05-06')!.holiday).toBe('Christi Himmelfahrt');
    expect(days.get('2027-05-18')!.school).toBe('Pfingstferien');
    expect(days.get('2027-05-22')!.school).toBeUndefined();
    expect(days.get('2027-05-20')).toMatchObject({ vacation: [{ title: 'Urlaub', shared: false }], birthdays: ['Nutzer 1 wird 9'] });
  });
});

describe('Brückentage', () => {
  const may = (extra: E[] = []) => planDays([holiday('2027-05-06', 'Christi Himmelfahrt'), ...extra], '2027-05-01', '2027-05-31');
  it('Feiertag am Donnerstag ⇒ Freitag nehmen, 4 Tage frei', () => {
    expect(bridges(may())).toEqual([{ take: ['2027-05-07'], from: '2027-05-06', to: '2027-05-09', total: 4, reason: 'Christi Himmelfahrt', inSchoolHolidays: false }]);
  });
  it('Feiertag am Mittwoch ⇒ zwei Möglichkeiten mit je 2 Urlaubstagen, 5 Tage frei', () => {
    const r = bridges(planDays([holiday('2027-11-17', 'Buß- und Bettag')], '2027-11-01', '2027-11-30'));
    expect(r.map((b) => [b.take, b.total])).toEqual([[['2027-11-15', '2027-11-16'], 5], [['2027-11-18', '2027-11-19'], 5]]);
  });
  it('nur Wochenende drumherum ist kein Brückentag; schon Urlaub ⇒ kein Tipp; in den Ferien markiert', () => {
    expect(bridges(planDays([], '2027-05-01', '2027-05-31'))).toEqual([]);
    expect(bridges(may([ev({ start: '2027-05-07', end: '2027-05-08', local: { vacation: true } as never })]))).toEqual([]);
    expect(bridges(may([ferien('2027-05-07', '2027-05-08')]))[0]!.inSchoolHolidays).toBe(true);
  });
});

describe('Schulferien und Urlaube', () => {
  it('Ferien-Abschnitte: Arbeitstage und wie viele davon mit Urlaub', () => {
    const days = planDays([
      ferien('2027-05-17', '2027-05-29'), holiday('2027-05-17', 'Pfingstmontag'),
      ev({ title: 'Urlaub', start: '2027-05-18', end: '2027-05-20', local: { vacation: true } as never }),
    ], '2027-05-01', '2027-05-31');
    expect(schoolBlocks(days)).toEqual([{ name: 'Pfingstferien', from: '2027-05-17', to: '2027-05-28', workdays: 9, covered: 2 }]);
  });
  it('Urlaube mit benötigten Urlaubstagen (ohne Wochenende/Feiertage), sortiert, nur im Zeitraum', () => {
    const evs = [
      ev({ title: 'Urlaub Ostsee', start: '2027-05-03', end: '2027-05-10', local: { vacation: true } as never }),
      holiday('2027-05-06', 'Christi Himmelfahrt'),
      ev({ title: 'Urlaub früher', start: '2026-01-01', end: '2026-01-05', local: { vacation: true } as never }),
    ];
    const days = planDays(evs, '2027-05-01', '2027-05-31');
    expect(trips(evs, days)).toEqual([{ title: 'Urlaub Ostsee', from: '2027-05-03', to: '2027-05-09', days: 7, shared: true, memberIds: [], workdays: 4 }]);
  });
});

describe('monthsFrom', () => {
  it('12 Monate ab dem aktuellen, über den Jahreswechsel; blättern um 12 zurück/vor', () => {
    expect(monthsFrom('2026-12-05', 0)).toEqual(['2026-12-01', '2027-01-01', '2027-02-01', '2027-03-01', '2027-04-01', '2027-05-01',
      '2027-06-01', '2027-07-01', '2027-08-01', '2027-09-01', '2027-10-01', '2027-11-01']);
    expect(monthsFrom('2026-12-05', -12)[0]).toBe('2025-12-01');
    expect(monthsFrom('2026-12-05', 12)[11]).toBe('2028-11-01');
  });
});

describe('Urlaubstage je Elternteil', () => {
  it('zählt Arbeitstage mit eigenem oder Familien-Urlaub im Jahr; Feiertage/Wochenende nicht; Überlappung einmal', () => {
    const vac = (start: string, end: string, memberIds: string[]) => ev({ title: 'Urlaub', start, end, memberIds, local: { vacation: true } as never });
    const events = [
      vac('2027-05-03', '2027-05-10', []), // Familie: Mo–So, darin Himmelfahrt ⇒ 4 Tage
      holiday('2027-05-06', 'Christi Himmelfahrt'),
      vac('2027-05-05', '2027-05-08', ['a']), // überlappt ⇒ nichts zusätzlich
      vac('2027-08-02', '2027-08-07', ['a']), // nur a: 5 Tage
      vac('2027-12-30', '2028-01-04', ['b']), // nur b: 30.–31.12. ⇒ 2 Tage in 2027
    ];
    expect(vacationUsed(events, 'a', 2027)).toBe(9);
    expect(vacationUsed(events, 'b', 2027)).toBe(6);
    expect(vacationUsed(events, 'b', 2028)).toBe(1); // Sa 1.1./So 2.1. frei, Mo 3.1. Urlaub, 4.1. = Ende (ausschließlich)
  });
});

describe('lastKitaDay', () => {
  it('letzter Schließtag, Ende ausschließlich; andere Termine zählen nicht', () => {
    const k = (title: string, start: string, end: string) => ev({ title, start, end });
    expect(lastKitaDay([k('Kita geschlossen', '2027-12-24', '2028-01-03'), k('Kita geschlossen', '2027-07-05', '2027-07-26'), k('Urlaub', '2028-02-01', '2028-02-05')])).toBe('2028-01-02');
    expect(lastKitaDay([])).toBe('');
  });
});

describe('Kita-Schließtag mit Dienst-Wort', () => {
  it('„Kita geschlossen (Fortbildung)“ zählt als Schließtag, nicht als Dienstreise', () => {
    const d = planDays([ev({ title: 'Kita geschlossen (Fortbildung)', start: '2027-03-10', end: '2027-03-11' })], '2027-03-09', '2027-03-12');
    expect(d.get('2027-03-10')).toMatchObject({ kita: 'Kita geschlossen (Fortbildung)', away: [] });
  });
});

describe('careBlocks', () => {
  const b = (name: string, from: string, to: string, kita = false) => ({ name, from, to, workdays: 1, covered: 0, ...(kita ? { kita: true } : {}) });
  const kita = [b('Kita geschlossen', '2027-05-07', '2027-05-07', true), b('Kita geschlossen', '2027-07-26', '2027-08-15', true)];
  const school = [b('Osterferien', '2027-03-22', '2027-04-02'), b('Sommerferien', '2027-07-08', '2027-08-20'), b('Herbstferien', '2027-10-11', '2027-10-23')];
  const show = (bs: ReturnType<typeof careBlocks>) => bs.map((x) => `${x.name}${x.info ? ' (info)' : ''}`);
  it('alle Schulferien nach Datum; vor der letzten Schließzeit nur zur Übersicht', () => {
    // Sommerferien berühren die Schließzeit ⇒ nicht als „Kita offen“; der Rest nach der letzten Schließzeit (16.–20.8.) zählt
    const all = careBlocks(kita, school);
    expect(show(all)).toEqual(['Osterferien (info)', 'Kita geschlossen', 'Kita geschlossen', 'Sommerferien', 'Herbstferien']);
    expect(all.find((x) => x.name === 'Sommerferien')).toMatchObject({ from: '2027-08-16', to: '2027-08-20' });
    const xmas = [b('Kita geschlossen', '2026-12-24', '2027-01-01', true)];
    expect(show(careBlocks(xmas, [b('Weihnachtsferien', '2026-12-23', '2027-01-02')], '2027-08-15'))).toEqual(['Kita geschlossen']);
    expect(careBlocks([], school).filter((x) => x.info)).toHaveLength(0);
  });
  it('Ferien über die letzte Schließzeit hinaus ohne Berührung: davor Übersicht, danach zählt', () => {
    const r = careBlocks([], [b('Sommerferien', '2027-07-08', '2027-08-20')], '2027-07-30');
    expect(r.map((x) => [x.from, x.to, !!x.info])).toEqual([['2027-07-08', '2027-07-30', true], ['2027-07-31', '2027-08-20', false]]);
  });
  it('Schließzeit hinter dem sichtbaren Zeitraum zählt mit (Ergebnis hängt nicht vom Blättern ab)', () => {
    expect(show(careBlocks(kita, school, '2027-12-31')).at(-1)).toBe('Herbstferien (info)');
    expect(show(careBlocks(kita, school, '2027-01-02')).at(-1)).toBe('Herbstferien'); // früherer Tag verschiebt nichts
  });
});
