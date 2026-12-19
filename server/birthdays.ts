// Geburtstage der Personen als ganztaegige Eintraege im Kalender („🎂 Sohn wird 6“) – nur lesen.
import { birthdaysBetween } from '../shared/birthdays.ts';
import type { CalendarEvent } from '../shared/types.ts';
import { addDay } from '../shared/zone.ts';
import { today } from './config.ts';
import { getDb } from './store.ts';

export function birthdayEvents(from: Date, to: Date): CalendarEvent[] {
  return birthdaysBetween(getDb().members, today(from), today(to)).map(({ member, date, age }) => ({
    id: `bday-${member.id}-${date.slice(0, 4)}`,
    title: `🎂 ${member.name} wird ${age}`,
    start: date,
    end: addDay(date, 1),
    allDay: true,
    memberIds: [member.id],
    origin: 'birthday',
    calendarId: null,
    calendarName: 'Geburtstage',
  }));
}
