// Einträge der Leiste – eine Liste für iPad (Leiste links) und iPhone (unten).
// Am iPhone passen nur vier Bereiche nebeneinander: der Rest steht dort unter „Mehr“.
import { Backpack, CalendarDays, CircleCheckBig, ClipboardList, HouseWifi, Phone, Plane } from 'lucide-react';
import type { Settings } from '../../shared/settings';
import type { View } from '../ctx';

export interface NavItem { v: View; label: string; icon: typeof CalendarDays }
/** Am iPhone direkt in der unteren Leiste (der Rest unter „Mehr“) */
export const COMPACT_SLOTS = 4;

export function navItems(settings: Settings, showSchool: boolean): NavItem[] {
  return [
    // Reihenfolge: erst Geplantes (Kalender = Startansicht, Stundenplan), dann Erledigen (Aufgaben, Listen)
    { v: 'calendar', label: 'Kalender', icon: CalendarDays },
    // Stundenplan (in der Leiste kurz „Schule“): sichtbar, sobald einer eingetragen ist (Eltern sehen ihn immer, um einen anzulegen) – außer abgeschaltet
    ...(showSchool && settings.features.school ? [{ v: 'school' as View, label: 'Schule', icon: Backpack }] : []),
    // Aufgaben und Listen: anfangs an, abschaltbar (Einstellungen → Funktionen); nur der Kalender ist immer da
    ...(settings.features.chores ? [{ v: 'chores' as View, label: 'Aufgaben', icon: CircleCheckBig }] : []),
    ...(settings.features.lists ? [{ v: 'lists' as View, label: 'Listen', icon: ClipboardList }] : []),
    // Einschaltbares (Einstellungen → Funktionen) – Code bleibt, auch wenn aus
    ...(settings.features.vacation ? [{ v: 'vacation' as View, label: 'Urlaub', icon: Plane }] : []),
    ...(settings.features.contacts ? [{ v: 'contacts' as View, label: 'Nummern', icon: Phone }] : []),
    ...(settings.features.home ? [{ v: 'home' as View, label: 'HomeKit', icon: HouseWifi }] : []),
  ];
}
