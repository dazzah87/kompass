import type { CalendarEvent, Member } from '../../../shared/types';
import { useApp } from '../../ctx';
import { eventColor, eventPeople, fmt } from '../../lib/date';
import { Face, cssVars } from '../ui';

const hm = (iso: string) => fmt(new Date(iso), 'HH:mm');
/** „12:30 – 13:30 Uhr“ */
const span = (e: Pick<CalendarEvent, 'start' | 'end'>) => `${hm(e.start)} – ${hm(e.end)} Uhr`;

/** Personen eines Termins mit Gesicht; ohne Person = „ganze Familie“ */
export function Who({ e, members }: { e: CalendarEvent; members: Member[] }) {
  const people = eventPeople(members, e);
  if (!people.length) return <span className="dn-who">ganze Familie</span>;
  return (
    <span className="dn-who">
      {people.map((m) => (
        <span key={m.id} className="dn-person"><span className="avatar" style={cssVars({ '--s': '24px', '--c': m.color })}><Face member={m} /></span>{m.name}</span>
      ))}
    </span>
  );
}

/** Farbige Karte (Farbe wie im Kalender): Uhrzeit · Abstand, Titel, Personen. Antippen öffnet den Termin. */
export function EventCard({ e, note }: { e: CalendarEvent; note?: string }) {
  const { members, openEvent } = useApp();
  const time = e.allDay ? 'ganztägig' : span(e);
  return (
    <button className="dn-card press" style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
      <span className="dn-meta">{time}{note && <> · <span className="dn-note">{note}</span></>}</span>
      <b>{e.title}</b>
      <Who e={e} members={members} />
    </button>
  );
}

/** Große Karte für das, was gerade läuft: Titel, Personen, Ort, rote Restzeit mit Balken */
export function NowCard({ e, left, done }: { e: CalendarEvent; left: string; done: number }) {
  const { members, openEvent } = useApp();
  return (
    <button className="dn-now press" style={cssVars({ '--c': eventColor(members, e), '--p': done })} onClick={() => openEvent(e)}>
      <b className="dn-title">{e.title}</b>
      <Who e={e} members={members} />
      {e.location && <span className="dn-place">{e.location}</span>}
      <span className="dn-left">{left}</span>
      <span className="dn-bar" aria-hidden><i /></span>
      <span className="dn-ends">{span(e)}</span>
    </button>
  );
}
