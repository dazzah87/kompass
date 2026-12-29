import { memberLabel } from '../../../shared/initial';
import { parseISO } from 'date-fns';
import { ExternalLink, Lock, MapPin, Pencil, StickyNote } from 'lucide-react';
import { linkLabel } from '../../../shared/eventLink';
import { isLongNotes, plainNotes } from '../../../shared/eventNotes';
import type { CalendarEvent } from '../../../shared/types';
import { rideText } from '../../../shared/rides';
import { useApp } from '../../ctx';
import { eventColor, fmt, memberOf, multiDay, timeRange } from '../../lib/date';
import { Modal, cssVars } from '../ui';
import { ClashNote } from './ClashNote';
import { EventMap } from './EventMap';
import { PeopleChoice, choosable } from './PeopleChoice';
import { ReminderNote } from './ReminderNote';
import { RideChoice, drivers } from './RideChoice';

/** Termin nur ansehen: aus Google/Outlook/iCloud (bearbeiten geht im jeweiligen Kalender) oder am gesperrten Wand-iPad
 *  (`onEdit`: Knopf „Bearbeiten“ statt Hinweis). */
export function EventDetails({ e, onClose, note, onEdit }: { e: CalendarEvent; onClose: () => void; note?: string; onEdit?: () => void }) {
  const { members, me } = useApp();
  const notes = plainNotes(e.notes);
  const adults = choosable(e) ? drivers(e, members) : [];
  // gesperrt nur zeigen, was eingetragen ist: Gesichter zur Auswahl sähen aus, als führen beide
  const rides = choosable(e) ? '' : e.ride && rideText(e.ride, (id) => memberOf(members, id)?.name);
  const who =
    e.memberIds
      .map((id) => memberOf(members, id))
      .filter(Boolean)
      .map((m) => memberLabel(m!))
      .join(', ') || 'Alle';
  return (
    <Modal title="Termin" onClose={onClose} roomy={isLongNotes(notes)}>
      <div className="ev-detail" style={cssVars({ '--c': eventColor(members, e) })}>
        <div className="t">{e.title}</div>
        <div className="muted u-fw-semibold">
          {multiDay(e) ? timeRange(e) : `${fmt(parseISO(e.start), 'EEEE, d. MMMM')} · ${timeRange(e)}`}
        </div>
        {e.location && (
          <div className="u-mt-3">
            <MapPin size={16} /> {e.location}
          </div>
        )}
        {!choosable(e) && <div className="hint u-mt-3">{who}</div>}
        {rides && <div className="hint u-mt-3">{rides}</div>}
      </div>
      <ReminderNote e={e} />
      {/* Für wen: Eltern wählen hier (Wand-iPad fragt beim Antippen nach der Eltern-PIN) */}
      {choosable(e) && <PeopleChoice e={e} />}
      {adults.length > 0 && <RideChoice e={e} adults={adults} />}
      {/* Beschreibung aus dem Kalender: dezent als Notiz gekennzeichnet (z. B. Sitzplätze, „Zahnbürste mitbringen“) */}
      {notes && (
        <section className="ev-notes">
          <div className="ev-notes-label">
            <StickyNote size={14} /> Notiz
          </div>
          <p>{notes}</p>
        </section>
      )}
      {/* Link zum Original (z. B. SpielerPlus: zu-/absagen) – nicht am Wand-iPad, dort würde Safari die App verlassen */}
      {e.link && me.role !== 'display' && (
        <a className="btn ev-link" href={e.link} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={20} /> {linkLabel(e.link)}
        </a>
      )}
      <EventMap place={e.location} color={eventColor(members, e)} />
      <ClashNote slot={e} ignore={{ id: e.id }} />
      {onEdit ? (
        <div className="row sp form-acts">
          <span />
          <button type="button" className="btn ghost" onClick={onEdit}>
            <Pencil size={20} /> Bearbeiten
          </button>
        </div>
      ) : (
        <div className="note">
          <Lock size={14} /> {note ?? `Aus „${e.calendarName}“ – bitte dort bearbeiten. Änderungen erscheinen hier nach wenigen Minuten.`}
        </div>
      )}
    </Modal>
  );
}
