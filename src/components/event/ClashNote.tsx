// Erklaert das Warnzeichen am Termin: wer hat zur selben Zeit schon was? (Formular und Detailansicht)
import { AlertTriangle } from 'lucide-react';
import { conflictsFor } from '../../../shared/conflicts';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useEvents } from '../../hooks';
import { clashLine, eventPeople } from '../../lib/date';

type Slot = Pick<CalendarEvent, 'start' | 'end' | 'allDay' | 'memberIds'>;

export function ClashNote({ slot, ignore }: { slot: Slot | null; ignore: { id?: string; localId?: string } }) {
  const { members } = useApp();
  const from = slot ? new Date(slot.start) : new Date(NaN);
  const to = slot ? new Date(slot.end) : new Date(NaN);
  // alle Tage, die der Termin beruehrt (auch ueber Mitternacht)
  const events = useEvents(from, to, Boolean(slot) && !slot!.allDay);
  if (!slot || !events.data) return null;
  const clashes = conflictsFor(slot, events.data, ignore);
  if (!clashes.length) return null;
  return (
    <div className="note warn" role="status" data-testid="clash">
      <AlertTriangle size={15} /> <b>Überschneidung</b> – zur selben Zeit:{' '}
      {clashes.slice(0, 2).map((c) => clashLine(c, eventPeople(members, c).map((m) => m.name).join(', '))).join(' · ')}
      {clashes.length > 2 && ` · +${clashes.length - 2}`}
    </div>
  );
}
