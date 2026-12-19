// Beispieltermine, damit das Dashboard vor dem Verbinden echter Kalender nicht leer ist.
import type { CalendarEvent } from '../shared/types.ts';
import { addDay, weekday, zonedTime } from '../shared/zone.ts';
import { today as localToday, TZ } from './config.ts';
import { getDb } from './store.ts';

export function demoEvents(from: Date, to: Date): CalendarEvent[] {
  const m = getDb().members.map((x) => x.id);
  const out: CalendarEvent[] = [];
  // Montag dieser Woche als Bezug
  const today = localToday();
  const monday = addDay(today, 1 - weekday(today));
  const add = (day: number, h: number, min: number, dur: number, title: string, who: number | null, location?: string) => {
    const start = new Date(zonedTime(addDay(monday, day), `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`, TZ));
    const end = new Date(start.getTime() + dur * 60_000);
    if (end < from || start > to) return;
    out.push({
      id: `demo-${day}-${h}${min}-${title}`,
      title,
      start: start.toISOString(),
      end: end.toISOString(),
      allDay: false,
      location,
      memberIds: who === null || !m[who] ? [] : [m[who]],
      origin: 'demo',
      calendarId: 'cal-demo',
      calendarName: 'Demo',
    });
  };
  const allDay = (day: number, days: number, title: string, who: number | null) => {
    const s = addDay(monday, day);
    const e = addDay(monday, day + days);
    if (new Date(e) < from || new Date(s) > to) return;
    out.push({
      id: `demo-ad-${day}-${title}`,
      title,
      start: s,
      end: e,
      allDay: true,
      memberIds: who === null || !m[who] ? [] : [m[who]],
      origin: 'demo',
      calendarId: 'cal-demo',
      calendarName: 'Demo',
    });
  };
  for (let w = -14; w <= 21; w += 7) {
    add(w + 0, 6, 30, 150, '🩰 Ballett', 2, 'Tanzschule');
    add(w + 0, 10, 30, 105, '🦷 Zahnarzt', 1, 'Praxis Dr. Meyer');
    add(w + 0, 13, 0, 100, '✏️ Hausaufgaben', 2);
    add(w + 0, 17, 15, 105, 'Englisch-Nachhilfe', 2);
    add(w + 1, 7, 0, 240, '🧘 Yoga-Kurs', 1);
    add(w + 1, 14, 0, 150, '🥨 Bäckerei', 0);
    add(w + 2, 8, 0, 90, '⚽ Fußball', 2, 'Sportplatz');
    add(w + 2, 11, 0, 240, 'Projekt-Workshop', 0);
    add(w + 2, 17, 10, 110, '☕ Kaffee mit Freundin', 1);
    add(w + 3, 5, 45, 75, '🏃 Joggen', 0);
    add(w + 3, 9, 0, 405, '👵 Oma besuchen', null);
    add(w + 4, 5, 30, 210, '📖 Lesen', 2);
    add(w + 4, 11, 0, 90, '🧹 Putzen', 0);
    add(w + 4, 15, 30, 150, 'Englisch-Nachhilfe', 2);
    add(w + 5, 10, 0, 120, '🛒 Wocheneinkauf', null);
    add(w + 6, 11, 0, 120, '🥐 Brunch mit Freunden', null, 'Café Sonne');
  }
  allDay(0, 1, '🎂 Geburtstag Patenkind', null);
  allDay(2, 1, 'Dienstreise', 1);
  allDay(4, 1, 'IKEA 🛋️', 2);
  allDay(9, 2, 'Kindergeburtstag', 2);
  return out;
}
