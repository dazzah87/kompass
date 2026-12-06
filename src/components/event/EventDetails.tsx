import { memberLabel } from '../../../shared/initial';
import { parseISO } from 'date-fns';
import { Lock, MapPin } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { eventColor, fmt, memberOf, multiDay, timeRange } from '../../lib/date';
import { Modal, cssVars } from '../ui';
import { ClashNote } from './ClashNote';
import { EventMap } from './EventMap';

/** Termin aus Google/Outlook/iCloud: nur ansehen (bearbeiten geht im jeweiligen Kalender). */
export function EventDetails({ e, onClose, note }: { e: CalendarEvent; onClose: () => void; note?: string }) {
  const { members } = useApp();
  const who = e.memberIds.map((id) => memberOf(members, id)).filter(Boolean).map((m) => memberLabel(m!)).join(', ') || 'Familie';
  return (
    <Modal title="Termin" onClose={onClose}>
      <div className="ev-detail" style={cssVars({ '--c': eventColor(members, e) })}>
        <div className="t">{e.title}</div>
        <div className="muted" style={{ fontWeight: 600 }}>{multiDay(e) ? timeRange(e) : `${fmt(parseISO(e.start), 'EEEE, d. MMMM')} · ${timeRange(e)}`}</div>
        {e.location && <div style={{ marginTop: 6 }}><MapPin size={15} /> {e.location}</div>}
        <div className="hint" style={{ marginTop: 6 }}>{who}</div>
      </div>
      <EventMap place={e.location} color={eventColor(members, e)} />
      <ClashNote slot={e} ignore={{ id: e.id }} />
      <div className="note"><Lock size={14} /> {note ?? `Aus „${e.calendarName}“ – bitte dort bearbeiten. Änderungen erscheinen hier nach wenigen Minuten.`}</div>
    </Modal>
  );
}
