// Welche Bereiche gerade an sind (Einstellungen → Allgemein → Funktionen). Auch der Kalender lässt sich abschalten (features.calendar).
// Aufgaben und Listen lassen sich abschalten: ihre Einträge bleiben gespeichert, sind aber unsichtbar und erinnern nicht.
import type { Settings } from './settings-types.ts';
import type { TodoList } from './todo-types.ts';

type Features = Pick<Settings, 'features'>;

/** Ist die Liste eines Eintrags sichtbar? Aufgaben ⇐ „Aufgaben“; To-Do ⇐ „Listen“; Einkauf ⇐ „Listen“ und „Einkaufsliste“ */
export function listOn(s: Features, list: TodoList): boolean {
  if (list === 'chores') return s.features.chores;
  return s.features.lists && (list !== 'shopping' || s.features.shopping);
}

/** „Mein Tag“ baut auf den Aufgaben auf: ohne Aufgaben kein „Mein Tag“ (auch kein Countdown, keine Belohnungen) */
export const kidDayOn = (s: Features & Pick<Settings, 'todos'>): boolean => s.features.chores && s.todos.kidDay;
