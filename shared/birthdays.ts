// Geburtstage aus dem Geburtsdatum der Personen: Alter und jaehrliche Eintraege im Kalender (rein, gut testbar).
import { dateParts, isDateKey } from './dates.ts';
import type { Member } from './types.ts';

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const pad = (n: number) => String(n).padStart(2, '0');

/** An welchem Tag wird in `year` gefeiert? 29.02. in Nicht-Schaltjahren am 28.02. */
export function celebration(birthday: string, year: number): string {
  const [, m, d] = dateParts(birthday);
  return `${year}-${pad(m)}-${pad(m === 2 && d === 29 && !isLeap(year) ? 28 : d)}`;
}

/** Alter an einem Tag (YYYY-MM-DD); zaehlt ab dem Feiertag hoch. */
export function ageOn(birthday: string, day: string): number {
  const by = Number(birthday.slice(0, 4));
  const y = Number(day.slice(0, 4));
  return y - by - (day < celebration(birthday, y) ? 1 : 0);
}

/** Geburtsdatum pruefen: gueltiges Datum, nicht in der Zukunft, nicht vor 1900. '' / null = loeschen. */
export function parseBirthday(v: unknown, today: string): { ok: true; v: string | null } | { ok: false } {
  if (v === null || v === '') return { ok: true, v: null };
  if (!isDateKey(v) || v > today || v < '1900-01-01') return { ok: false };
  return { ok: true, v };
}

export interface BirthdayItem {
  member: Member;
  date: string;
  age: number;
}

/** Alle Geburtstage zwischen from und to (YYYY-MM-DD, beide inklusive), ab dem 1. Geburtstag. */
export function birthdaysBetween(members: Member[], from: string, to: string): BirthdayItem[] {
  const out: BirthdayItem[] = [];
  for (const member of members) {
    if (!member.birthday) continue;
    for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
      const date = celebration(member.birthday, y);
      const age = y - Number(member.birthday.slice(0, 4));
      if (age >= 1 && date >= from && date <= to) out.push({ member, date, age });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
