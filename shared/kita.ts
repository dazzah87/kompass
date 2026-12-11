// Kita geschlossen (rein): Ganztags-Termine wie „Kita geschlossen“, „Kita Schließzeit“, „Betriebsferien Kita“.
// Eigene Datei, damit shared/business.ts (Dienstreisen) und shared/vacation.ts sie ohne Kreis-Import nutzen.
import type { CalendarEvent } from './types.ts';

type Ev = Pick<CalendarEvent, 'title' | 'allDay' | 'origin'>;

const own = (e: Ev) => e.allDay && e.origin !== 'holiday' && e.origin !== 'birthday';
/** Kita zu = Ganztags-Termin wie „Kita geschlossen“, „Kita Schließzeit“, „Betriebsferien Kita“ */
export const isKitaClosed = (e: Ev) => own(e) && KITA.test(e.title) && CLOSED.test(e.title);
/** Kita-Wörter; „Hort“ nur als eigenes Wort bzw. Wortanfang (nicht „Shorts“, „Kohorte“) */
export const KITA = /kita|krippe|kindergarten|(^|[^a-zäöüß])hort/i;
/** „zu“ nur als „geschlossen“ – nicht als Richtung („Ausflug zu den Bauern“, „zu Oma“) */
const CLOSED = /geschlossen|schlie(ß|ss)|betriebsferien|\bzu\b(?!\s+(den|der|dem|die|das|ein|eine|einem|einer|oma|opa|hause|besuch)\b)/i;
