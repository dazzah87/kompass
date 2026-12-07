// Einträge der Leiste – eine Liste für iPad (Leiste links) und iPhone (unten).
// Am iPhone passen nur vier Bereiche nebeneinander: der Rest steht dort unter „Mehr“.
import { Apple, Backpack, CalendarDays, CircleCheckBig, ClipboardList, Phone, Plane } from 'lucide-react';
import type { Settings } from '../../shared/settings';
import type { View } from '../ctx';

export interface NavItem { v: View; label: string; short?: string; icon: typeof CalendarDays }
/** Am iPhone direkt in der unteren Leiste (der Rest unter „Mehr“) */
export const COMPACT_SLOTS = 4;

export function navItems(settings: Settings, showSchool: boolean): NavItem[] {
  return [
    // Reihenfolge: erst Geplantes (Kalender = Startansicht, Stundenplan), dann Erledigen (Aufgaben, Listen)
    { v: 'calendar', label: 'Kalender', icon: CalendarDays },
    // Stundenplan: sichtbar, sobald einer eingetragen ist (Eltern sehen ihn immer, um einen anzulegen) – außer abgeschaltet
    ...(showSchool && settings.features.school ? [{ v: 'school' as View, label: 'Stundenplan', short: 'Schule', icon: Backpack }] : []),
    { v: 'chores', label: 'Aufgaben', icon: CircleCheckBig },
    { v: 'lists', label: 'Listen', icon: ClipboardList },
    // Einschaltbares (Einstellungen → Allgemein) – Code bleibt, auch wenn aus
    ...(settings.features.mealPlanner ? [{ v: 'meals' as View, label: 'Essen', icon: Apple }] : []),
    ...(settings.features.vacation ? [{ v: 'vacation' as View, label: 'Urlaub', icon: Plane }] : []),
    ...(settings.features.contacts ? [{ v: 'contacts' as View, label: 'Nummern', icon: Phone }] : []),
  ];
}
