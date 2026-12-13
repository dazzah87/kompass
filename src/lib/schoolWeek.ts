// Stundenplan: welche Woche er zeigt. Am Wochenende ist die vergangene Schulwoche vorbei –
// dann zeigt „Heute“ (und das Öffnen von „Schule“) die kommende Woche.
import { isSameDay, isSameISOWeek, isWeekend, nextMonday, startOfDay } from 'date-fns';

/** „Heute“ für den Stundenplan: Sa/So ⇒ der nächste Montag, sonst heute */
export const schoolToday = (now: Date): Date => (isWeekend(now) ? nextMonday(startOfDay(now)) : now);

/** Beim Öffnen von „Schule“: zeigt der Kalender gerade diese Woche, gilt `schoolToday`; sonst die im Kalender gewählte Woche */
export const schoolEntry = (calAnchor: Date, now: Date): Date =>
  (isSameISOWeek(calAnchor, now) ? schoolToday(now) : calAnchor);

/** Neuer Zeitpunkt aus „Heute“/Pfeilen/Wischen: nur „Heute“ (= heutiges Datum) wird zur Schulwoche, Blättern bleibt, wie es ist */
export const schoolStep = (anchor: Date, now: Date): Date => (isSameDay(anchor, now) ? schoolToday(now) : anchor);
