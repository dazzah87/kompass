// Plus-Menü („Neu“): Einträge in derselben Reihenfolge wie die Leiste (Einstellungen → Funktionen, shared/navOrder.ts).
import { listOn } from '../../shared/features';
import type { Settings } from '../../shared/settings';

export type PlusItem = 'event' | 'chores' | 'todo' | 'shopping' | 'contact';

/** Termin zuerst (Kalender steht immer oben), dann je Bereich der Leiste sein Eintrag: Aufgaben → Aufgabe, Listen → To-Do
 *  und Einkauf, Nummern → Nummer (nur Eltern; wechselt zu „Nummern“ und öffnet dort das Formular).
 *  Schule, Urlaub und HomeKit haben nichts zum Anlegen. */
export function plusItems(settings: Settings, opts: { contacts: boolean } /* Nummern pflegen nur Eltern */): PlusItem[] {
  const out: PlusItem[] = ['event'];
  for (const k of settings.navOrder) {
    if (k === 'chores' && listOn(settings, 'chores')) out.push('chores');
    if (k === 'lists') out.push(...(['todo', 'shopping'] as const).filter((l) => listOn(settings, l)));
    if (k === 'contacts' && settings.features.contacts && opts.contacts) out.push('contact');
  }
  return out;
}
