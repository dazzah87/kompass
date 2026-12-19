// Zurück zur Startansicht (Logo-Knopf oder Leerlauf am Wand-iPad): Kalender, heute.
// Logo: die zuletzt gewählte Ansicht (Tag/Woche/2 Wochen/Monat) bleibt – sonst springt man z. B. aus der Woche wieder in den Monat.
// Leerlauf: zurück zur eingestellten Startansicht (mode null ⇒ Gerät > Familie).
import type { Settings } from '../../../../shared/settings';
import type { CalView } from '../../../../shared/types';
import type { View } from '../../../ctx';

export interface CalState {
  anchor: Date;
  mode: CalView | null;
}

export function homeCal(cur: CalState, now: Date, keepView: boolean): CalState {
  return { anchor: now, mode: keepView ? cur.mode : null };
}

/** Bereich abgeschaltet (Funktionen)? Dann führen alte Links/Lesezeichen in den Kalender (Kalender aus: zur Startseite) – samt passendem Titel */
export function viewOff(view: View, f: Settings['features'] | undefined): boolean {
  if (!f) return false;
  // alle abschaltbaren Bereiche: sonst stünde z. B. „Musik“ über dem Kalender (MainBody zeigt dann den Kalender)
  const off: Partial<Record<View, boolean>> = {
    calendar: !f.calendar,
    school: !f.school,
    chores: !f.chores,
    lists: !f.lists,
    vacation: !f.vacation,
    contacts: !f.contacts,
    home: !f.home,
  };
  return !!off[view];
}

/** Wohin „zurück“ führt (Leerlauf am Wand-iPad, Bereich aus): Startseite, wenn gewählt oder der Kalender aus ist */
export const homeView = (f: Settings['features'] | undefined, target: Settings['display']['idleTarget'] | undefined): View =>
  f && !f.calendar ? 'start' : target === 'start' ? 'start' : 'calendar';
