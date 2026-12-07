// Zahnrad oben rechts: öffnet die Einstellungen – erneut getippt geht es zurück, wo man vorher war.
import type { View } from '../ctx';

export function gearTarget(view: View, last: View): View {
  if (view !== 'settings') return 'settings';
  return last === 'settings' ? 'calendar' : last;
}
