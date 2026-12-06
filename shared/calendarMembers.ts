// Rein: für wen die Termine eines Kalender-Links sind.
import type { CalendarSource } from './types.ts';

/** Bewusst gewählte Personen (memberIds) gelten. Ohne Auswahl gehört ein Kalender in einer Personenkarte dieser
 *  Person (memberId) – nur Kalender unter „Familie“ sind dann für die ganze Familie (leer). */
export const calendarMembers = (c: Pick<CalendarSource, 'memberIds'> & { memberId?: string | null }): string[] =>
  c.memberIds?.length ? c.memberIds : c.memberId ? [c.memberId] : [];
