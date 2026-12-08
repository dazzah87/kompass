// Ruhemodus (rein): ist gerade Nachtzeit? Gilt er auf diesem Geraet? Was kommt als Naechstes?
import { addDays, startOfDay } from 'date-fns';
import type { CalendarEvent } from '../../shared/types';
import type { DevicePrefs } from './prefs';

/** Stunde in [from, to) – auch ueber Mitternacht (22–6) */
export const inQuiet = (hour: number, q: { from: number; to: number }) =>
  q.from === q.to ? false : q.from > q.to ? hour >= q.from || hour < q.to : hour >= q.from && hour < q.to;

/** Display wach halten? Nicht im Ruhemodus: dann darf die automatische Sperre des iPads den Bildschirm wirklich
 *  ausschalten – ein schwarzes Bild allein laesst die Beleuchtung (LCD) an und kostet Akku. */
export const holdAwake = (want: boolean, resting: boolean) => want && !resting;

/** auto: nur am Wand-Display (Login-Rolle), an Eltern-Handys nie von selbst */
export const quietEnabled = (pref: DevicePrefs['quiet'], role: string) => (pref === 'auto' ? role === 'display' : pref === 'on');

/** Erster Termin „als Naechstes“: abends der von morgen, nachts/fruehmorgens der von heute */
export function nextUp(events: CalendarEvent[], now: Date): { e: CalendarEvent; day: 'heute' | 'morgen' } | null {
  const day = now.getHours() >= 12 ? addDays(startOfDay(now), 1) : startOfDay(now);
  const end = addDays(day, 1);
  const startOf = (e: CalendarEvent) => (e.allDay ? new Date(`${e.start}T00:00`) : new Date(e.start));
  const list = events
    .filter((e) => e.origin !== 'holiday' && startOf(e) >= day && startOf(e) < end && startOf(e) >= (e.allDay ? day : now))
    .sort((a, b) => +startOf(a) - +startOf(b));
  // Termin mit Uhrzeit ist wichtiger (Wecker!); sonst Ganztaegiges wie „Ausflug“
  const pick = list.find((e) => !e.allDay) ?? list[0];
  return pick ? { e: pick, day: +day === +startOfDay(now) ? 'heute' : 'morgen' } : null;
}

/** Abendmodus: ab `evening.from` gedimmt, bis die Ruhezeit morgens endet (quiet.to). Gleiche Geraete-Regel wie der Ruhemodus. */
export const inEvening = (hour: number, evening: { on: boolean; from: number }, quiet: { to: number }) =>
  evening.on && inQuiet(hour, { from: evening.from, to: quiet.to });
