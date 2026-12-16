// Gesetzliche Feiertage je Bundesland – rein, ohne Netz.
// Dient als Rueckfall, wenn die Online-Quelle (OpenHolidays) nicht erreichbar ist.
// Einmalige Sonder-Feiertage (z. B. Berlin 8.5.2025) kennt nur die Online-Quelle.
import type { CalendarEvent } from './types.ts';

export const REGIONS = {
  BW: 'Baden-Württemberg',
  BY: 'Bayern',
  BE: 'Berlin',
  BB: 'Brandenburg',
  HB: 'Bremen',
  HH: 'Hamburg',
  HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern',
  NI: 'Niedersachsen',
  NW: 'Nordrhein-Westfalen',
  RP: 'Rheinland-Pfalz',
  SL: 'Saarland',
  SN: 'Sachsen',
  ST: 'Sachsen-Anhalt',
  SH: 'Schleswig-Holstein',
  TH: 'Thüringen',
} as const;
export type Region = keyof typeof REGIONS;
export const isRegion = (v: unknown): v is Region => typeof v === 'string' && v in REGIONS;

/** Ein freier Tag oder Zeitraum; end inklusive (YYYY-MM-DD) */
export interface HolidayItem {
  start: string;
  end: string;
  name: string;
  kind: 'public' | 'school';
  /** Schulferien: fuer welche Bundeslaender */ regions?: Region[];
}

/** Kalendername der Einträge – daran erkennen alle Ansichten die Art (Server setzt ihn in server/holidays.ts) */
export const SCHOOL_HOLIDAYS = 'Schulferien';
export const PUBLIC_HOLIDAY = 'Gesetzlicher Feiertag';

type HolidayLike = Pick<CalendarEvent, 'origin' | 'start' | 'end' | 'calendarName'>;
/** Schulferien-Eintrag im Kalender? */
export const isSchoolHoliday = (e: Pick<CalendarEvent, 'origin' | 'calendarName'>) =>
  e.origin === 'holiday' && e.calendarName === SCHOOL_HOLIDAYS;
/** Feiertage/Schulferien an einem Tag (Ganztags-Einträge, Ende ausschließlich); gesetzlicher Feiertag zuerst */
export const holidaysOn = <T extends HolidayLike>(events: T[], day: string): T[] =>
  events
    .filter((e) => e.origin === 'holiday' && e.start <= day && day < e.end)
    .sort((a, b) => Number(isSchoolHoliday(a)) - Number(isSchoolHoliday(b)));

const key = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const plus = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/** Ostersonntag (gregorianisch, Gauss/Meeus) */
export function easter(y: number): Date {
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    d = Math.floor(b / 4),
    e = b % 4;
  const f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  return utc(y, month, ((h + l - 7 * m + 114) % 31) + 1);
}

/** Buss- und Bettag: Mittwoch vor dem 23. November */
const repentance = (y: number) => {
  const d = utc(y, 11, 22);
  return plus(d, -((d.getUTCDay() + 4) % 7));
};

type Rule = [name: string, date: (y: number) => Date, regions: Region[] | 'all', since?: number];
const RULES: Rule[] = [
  ['Neujahr', (y) => utc(y, 1, 1), 'all'],
  ['Heilige Drei Könige', (y) => utc(y, 1, 6), ['BW', 'BY', 'ST']],
  ['Internationaler Frauentag', (y) => utc(y, 3, 8), ['BE'], 2019],
  ['Internationaler Frauentag', (y) => utc(y, 3, 8), ['MV'], 2023],
  ['Karfreitag', (y) => plus(easter(y), -2), 'all'],
  ['Ostersonntag', (y) => easter(y), ['BB']],
  ['Ostermontag', (y) => plus(easter(y), 1), 'all'],
  ['Tag der Arbeit', (y) => utc(y, 5, 1), 'all'],
  ['Christi Himmelfahrt', (y) => plus(easter(y), 39), 'all'],
  ['Pfingstsonntag', (y) => plus(easter(y), 49), ['BB']],
  ['Pfingstmontag', (y) => plus(easter(y), 50), 'all'],
  ['Fronleichnam', (y) => plus(easter(y), 60), ['BW', 'BY', 'HE', 'NW', 'RP', 'SL']],
  ['Mariä Himmelfahrt', (y) => utc(y, 8, 15), ['SL']],
  ['Weltkindertag', (y) => utc(y, 9, 20), ['TH'], 2019],
  ['Tag der Deutschen Einheit', (y) => utc(y, 10, 3), 'all'],
  ['Reformationstag', (y) => utc(y, 10, 31), ['BB', 'MV', 'SN', 'ST', 'TH']],
  ['Reformationstag', (y) => utc(y, 10, 31), ['HB', 'HH', 'NI', 'SH'], 2018],
  ['Allerheiligen', (y) => utc(y, 11, 1), ['BW', 'BY', 'NW', 'RP', 'SL']],
  ['Buß- und Bettag', repentance, ['SN']],
  ['1. Weihnachtstag', (y) => utc(y, 12, 25), 'all'],
  ['2. Weihnachtstag', (y) => utc(y, 12, 26), 'all'],
];

/** Gesetzliche Feiertage eines Jahres fuer ein Bundesland, nach Datum sortiert */
export function publicHolidays(year: number, region: Region): HolidayItem[] {
  return RULES.filter(([, , regions, since]) => (regions === 'all' || regions.includes(region)) && (!since || year >= since))
    .map(([name, date]) => {
      const d = key(date(year));
      return { start: d, end: d, name, kind: 'public' as const };
    })
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** Längste glaubhafte Ferien (Sommerferien ~6–7 Wochen). Längeres aus dem Netz wird verworfen – sonst
 *  liefe die tageweise Zusammenfassung über Jahrtausende. */
export const MAX_HOLIDAY_DAYS = 120;
export const plausibleSpan = (start: string, end: string) =>
  end >= start && Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`) <= MAX_HOLIDAY_DAYS * 86400_000;

/**
 * Schulferien mehrerer Laender fuer die Anzeige zusammenfassen: gleichnamige Ferien werden tageweise
 * zu Abschnitten mit derselben Laender-Menge. Beispiel: BE 19.–31.10., BB/HH 20.–30.10.
 * → 19.10. (BE), 20.–30.10. (BE, BB, HH), 31.10. (BE). So steht pro Tag nur EIN Eintrag je Ferienname.
 */
export function segmentSchool(items: HolidayItem[]): HolidayItem[] {
  const byName = new Map<string, Map<string, Set<Region>>>();
  for (const i of items) {
    if (i.kind !== 'school' || !plausibleSpan(i.start, i.end)) continue;
    const days = byName.get(i.name) ?? new Map<string, Set<Region>>();
    byName.set(i.name, days);
    for (let d = new Date(`${i.start}T00:00:00Z`); key(d) <= i.end; d = plus(d, 1)) {
      const set = days.get(key(d)) ?? new Set<Region>();
      for (const r of i.regions ?? []) set.add(r);
      days.set(key(d), set);
    }
  }
  const out: HolidayItem[] = [];
  for (const [name, days] of byName) {
    let cur: HolidayItem | null = null;
    for (const day of [...days.keys()].sort()) {
      const regions = [...days.get(day)!].sort();
      const sig = regions.join(',');
      const prev = cur && key(plus(new Date(`${cur.end}T00:00:00Z`), 1)) === day && (cur.regions ?? []).join(',') === sig;
      if (prev) cur!.end = day;
      else {
        cur = { start: day, end: day, name, kind: 'school', regions };
        out.push(cur);
      }
    }
  }
  return [...items.filter((i) => i.kind !== 'school'), ...out].sort(
    (a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name),
  );
}
