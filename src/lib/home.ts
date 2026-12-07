// Zurück zur Startansicht (Logo-Knopf oder Leerlauf am Wand-iPad): Kalender, heute.
// Logo: die zuletzt gewählte Ansicht (Tag/Woche/2 Wochen/Monat) bleibt – sonst springt man z. B. aus der Woche wieder in den Monat.
// Leerlauf: zurück zur eingestellten Startansicht (mode null ⇒ Gerät > Familie).
import type { CalView } from '../../shared/types';

export interface CalState { anchor: Date; mode: CalView | null }

export function homeCal(cur: CalState, now: Date, keepView: boolean): CalState {
  return { anchor: now, mode: keepView ? cur.mode : null };
}
