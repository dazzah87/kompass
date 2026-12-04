// Geburtstage der Personen als ganztaegige Eintraege im Kalender („🎂 Sohn wird 6“) – nur lesen.
import { addDays, format, parseISO } from 'date-fns';
import { birthdaysBetween } from '../shared/birthdays.ts';
import type { CalendarEvent } from '../shared/types.ts';
import { dateKey, getDb } from './store.ts';

export function birthdayEvents(from: Date, to: Date): CalendarEvent[] {
  return birthdaysBetween(getDb().members, dateKey(from), dateKey(to)).map(({ member, date, age }) => ({
    id: `bday-${member.id}-${date.slice(0, 4)}`, title: `🎂 ${member.name} wird ${age}`,
    start: date, end: format(addDays(parseISO(date), 1), 'yyyy-MM-dd'), allDay: true,
    memberIds: [member.id], origin: 'birthday', calendarId: null, calendarName: 'Geburtstage',
  }));
}
