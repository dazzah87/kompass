// Überschneidung derselben Person: ⚠ am Termin – in Woche, Tag, Monat und iPhone-Liste gleich (Erklärung im Termin: ClashNote)
import { AlertTriangle } from 'lucide-react';
import { useMemo } from 'react';
import { conflictIds } from '../../../shared/conflicts';
import type { CalendarEvent } from '../../../shared/types';

export const ClashMark = ({ size = 14 }: { size?: number }) => (
  <AlertTriangle size={size} className="clash-mark" aria-label="Überschneidung" role="img" />
);

/** Termine, die sich mit einem anderen derselben Person überschneiden */
export const useClashes = (events: CalendarEvent[]) => useMemo(() => conflictIds(events), [events]);
