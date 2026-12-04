// Beispieltermine, damit das Dashboard vor dem Verbinden echter Kalender nicht leer ist.
import type { CalendarEvent } from '../shared/types.ts';
import { TZ, getDb } from './store.ts';


function tzOffsetMinutes(utcMs: number): number {
  const part = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'shortOffset' })
    .formatToParts(new Date(utcMs)).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-]\d+)(?::(\d+))?/.exec(part);
  return m ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] ?? 0) : 0;
}

function zonedDate(y: number, m: number, d: number, h: number, min: number): Date {
  const guess = Date.UTC(y, m, d, h, min);
  return new Date(guess - tzOffsetMinutes(guess) * 60_000);
}

export function demoEvents(from: Date, to: Date): CalendarEvent[] {
  const m = getDb().members.map((x) => x.id);
  const out: CalendarEvent[] = [];
  const [ty, tm, td] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()).split('-').map(Number);
  // Montag dieser Woche als Bezug
  const dow = (new Date(Date.UTC(ty, tm - 1, td)).getUTCDay() + 6) % 7;
  const base = td - dow;
  const add = (day: number, h: number, min: number, dur: number, title: string, who: number | null, location?: string) => {
    const start = zonedDate(ty, tm - 1, base + day, h, min);
    const end = new Date(start.getTime() + dur * 60_000);
    if (end < from || start > to) return;
    out.push({ id: `demo-${day}-${h}${min}-${title}`, title, start: start.toISOString(), end: end.toISOString(), allDay: false,
      location, memberIds: who === null || !m[who] ? [] : [m[who]], origin: 'demo', calendarId: 'cal-demo', calendarName: 'Demo' });
  };
  const allDay = (day: number, days: number, title: string, who: number | null) => {
    const s = new Date(Date.UTC(ty, tm - 1, base + day));
    const e = new Date(Date.UTC(ty, tm - 1, base + day + days));
    if (e < from || s > to) return;
    out.push({ id: `demo-ad-${day}-${title}`, title, start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10),
      allDay: true, memberIds: who === null || !m[who] ? [] : [m[who]], origin: 'demo', calendarId: 'cal-demo', calendarName: 'Demo' });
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
