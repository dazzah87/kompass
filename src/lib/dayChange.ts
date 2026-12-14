// Tagwechsel (rein): Um Mitternacht springt die App auf den neuen Tag – Aufgaben, „Mein Tag“ und Kalender.
// Gesteuert von src/appHooks.ts (useDayChange): prüft jede Minute und beim Aufwachen des Geräts.
import { dayKey } from './date';
import type { QueryRoot } from './queryKeys';

/** Was beim Tagwechsel neu geladen wird (Erledigt-Stand, Sterne, Termine von heute) */
export const DAY_QUERIES: readonly QueryRoot[] = ['todos', 'stars', 'events'];

/** Neuer Anker für den Kalender: Wer „heute“ ansah, sieht danach den neuen Tag; wer weggeblättert hat, bleibt dort. */
export function rollAnchor(anchor: Date, prevDay: string, now: Date): Date {
  return dayKey(anchor) === prevDay ? now : anchor;
}

/** Hat sich der Tag seit `prevDay` geändert? */
export const dayChanged = (prevDay: string, now: Date) => dayKey(now) !== prevDay;
