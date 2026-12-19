// Einträge der Leiste – eine Liste für iPad (Leiste links) und iPhone (unten).
// Am iPhone passen nur vier Bereiche nebeneinander: der Rest steht dort unter „Mehr“.
import { createElement, type ComponentType } from 'react';
import { Backpack, CalendarDays, CircleCheckBig, ClipboardList, MapPin, Music, Plane } from 'lucide-react';
import type { NavFeature } from '../../shared/navOrder';
import type { Settings } from '../../shared/settings';
import type { View } from '../ctx';
import { CompassMark } from './CompassMark';
import { AREA_NAME } from '../lib/areas';

export interface NavItem {
  v: View;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
}
/** Am iPhone direkt in der unteren Leiste (der Rest unter „Mehr“) */
export const COMPACT_SLOTS = 4;

/** Kalender: steht immer oben, nicht sortierbar */
export const CALENDAR_ENTRY: NavItem = { v: 'calendar', label: AREA_NAME.calendar, icon: CalendarDays };

/** Entwurf Startseite: alle eingeschalteten Bereiche als Kacheln auf einer Seite. Symbol ist der Kompass (ersetzt das Logo oben).
 *  Gleiche Größe wie die anderen Symbole: der Ring füllt sie so weit wie deren Striche – größer schob „Start“ unten tiefer. */
const StartIcon = ({ size = 28 }: { size?: number }) => createElement(CompassMark, { size });
export const START_ENTRY: NavItem = { v: 'start', label: 'Start', icon: StartIcon };

/** Sortierbare Bereiche (Reihenfolge: Einstellungen → Funktionen, shared/navOrder.ts) (Namen: src/lib/areas.ts) */
export const NAV_ENTRY: Record<NavFeature, NavItem> = {
  school: { v: 'school', label: AREA_NAME.school, icon: Backpack },
  chores: { v: 'chores', label: AREA_NAME.chores, icon: CircleCheckBig },
  lists: { v: 'lists', label: AREA_NAME.lists, icon: ClipboardList },
  vacation: { v: 'vacation', label: AREA_NAME.vacation, icon: Plane },
  contacts: { v: 'contacts', label: AREA_NAME.contacts, icon: MapPin },
  home: { v: 'home', label: AREA_NAME.home, icon: Music },
};

/** Startseite, dann der Kalender (abschaltbar, Dez. 2026), darunter die eingeschalteten Bereiche in der gewählten Reihenfolge.
 *  Stundenplan zusätzlich nur, wenn einer eingetragen ist (Eltern sehen ihn immer, um einen anzulegen). */
export function navItems(settings: Settings, showSchool: boolean): NavItem[] {
  const on = (k: NavFeature) => settings.features[k] && (k !== 'school' || showSchool);
  return [START_ENTRY, ...(settings.features.calendar ? [CALENDAR_ENTRY] : []), ...settings.navOrder.filter(on).map((k) => NAV_ENTRY[k])];
}
