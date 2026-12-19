// Ein Name je Bereich – überall gleich: Leiste, Seitentitel, Einstellungen → Funktionen, Hinweise, Zustand.
// Die Schlüssel (school, vacation, contacts, home …) sind gespeicherte Daten und bleiben; angezeigt wird nur dieser Name.
import type { AutoFeature } from '../../shared/featureUse';
import type { NavFeature } from '../../shared/navOrder';

export type Area = NavFeature | AutoFeature | 'calendar';

export const AREA_NAME: Record<Area, string> = {
  calendar: 'Kalender',
  school: 'Schule',
  chores: 'Aufgaben',
  lists: 'Listen',
  shopping: 'Einkaufsliste',
  vacation: 'Vorfreude', // Urlaub und Schulferien – kurz und ohne „Urlaub“ doppelt
  contacts: 'Lokales',
  home: 'Musik',
};
