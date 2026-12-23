// Dienstlich (rein): Termine wie „Dienstreise“, „Tagung“, „Kongress“, „DGP“ oder „Arbeitsessen“ am Titel erkennen;
// „Name in Ort“ erkennt der Server (`trip`, shared/tripTitle.ts).
// Reise = ganztägig oder ab 24 Std. (die Person ist den ganzen Tag weg); sonst nur zu dieser Uhrzeit (z. B. Arbeitsessen).
import { isKitaClosed } from './kita.ts';
import type { CalendarEvent } from './types.ts';

type Ev = Pick<CalendarEvent, 'title' | 'origin'> & Partial<Pick<CalendarEvent, 'allDay' | 'trip'>>;
/** Ganze Wörter; „…tagung“/„…kongress“ auch als Wortende (Jahrestagung, Fachkongress), aber nicht „Tagungsraum“.
 *  Bewusst ohne „Messe“ (Gottesdienst) und „…konferenz“ (Videokonferenz, Klassenkonferenz: man ist nicht weg). */
const WORD =
  /(^|[^a-zäöüß])(dienstreise|geschäftsreise|dienstlich|konferenz|fortbildung|dgp|arbeitsessen|geschäftsessen)(?![a-zäöüß])|(tagung|kongress)(?![a-zäöüß])/i;
const DAY = 24 * 3600_000;

/** Dienstlicher Termin (nicht Feiertage/Geburtstage, nicht „Kita geschlossen (Fortbildung)“ – das ist ein Schließtag) */
export const isBusiness = (e: Ev) =>
  e.origin !== 'holiday' &&
  e.origin !== 'birthday' &&
  (e.trip || WORD.test(e.title)) &&
  !isKitaClosed({ title: e.title, origin: e.origin, allDay: e.allDay ?? false });

/** Ganztägig oder ab 24 Std.: die Person ist den ganzen Tag weg (im Kalender ein Balken) */
export const isLong = (e: Pick<CalendarEvent, 'allDay' | 'start' | 'end'>) => e.allDay || Date.parse(e.end) - Date.parse(e.start) >= DAY;

/** Dienstreise: dienstlich und ganztägig bzw. ab 24 Std. – zählt in der Ferienbetreuung als „nicht da“ */
export const isTrip = (e: Ev & Pick<CalendarEvent, 'allDay' | 'start' | 'end'>) => isBusiness(e) && isLong(e);

/** Essen statt Reise (für das Symbol im Kalender): nur zusammengesetzt (Arbeitsessen, Abendessen) – nicht die Stadt Essen */
export const isMeal = (e: Pick<CalendarEvent, 'title'>) => /[a-zäöüß]essen(?![a-zäöüß])/i.test(e.title);
