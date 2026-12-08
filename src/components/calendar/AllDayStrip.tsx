import { differenceInCalendarDays, isToday, startOfDay } from "date-fns";
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { asBar, dayRange, eventColor, eventPeople, fmt, onDay } from '../../lib/date';
import { Face, cssVars } from '../ui';

/** Ganztägiges (und Mehrtägiges mit Uhrzeit) an diesem Tag */
export const allDayOn = (events: CalendarEvent[], day: Date) => events.filter((e) => asBar(e) && onDay(e, day));

/** „Tag 2 von 5“ bzw. „bis Fr 18:00“ */
export function spanNote(e: CalendarEvent, day: Date): string {
  if (!e.allDay) { const end = new Date(e.end); return startOfDay(end).getTime() === startOfDay(day).getTime() ? `bis ${fmt(end, 'HH:mm')} Uhr` : `bis ${fmt(end, 'EEE HH:mm')}`; }
  const [a, b] = dayRange(e);
  const total = differenceInCalendarDays(new Date(b), new Date(a));
  if (total <= 1) return '';
  return `Tag ${differenceInCalendarDays(startOfDay(day), new Date(a)) + 1} von ${total}`;
}

function Faces({ e }: { e: CalendarEvent }) {
  const { members } = useApp();
  const people = eventPeople(members, e);
  if (!people.length) return null;
  return <span className="ad-faces">{people.map((m) => <span key={m.id} className="avatar" style={cssVars({ '--s': '26px', '--c': m.color })}><Face member={m} /></span>)}</span>;
}

/** A: Leiste über beiden Spalten */
export function AllDayStrip({ list, day }: { list: CalendarEvent[]; day: Date }) {
  const { members, openEvent } = useApp();
  if (!list.length) return null;
  return (
    <div className="ad-strip" aria-label="Ganztägig">
      <span className="ad-strip-label">Ganztägig</span>
      {list.map((e) => { const note = spanNote(e, day); return (
        <button key={e.id} className="ad-chip press" style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
          <Faces e={e} /><b>{e.title}</b>{note && <span className="ad-note">{note}</span>}
        </button>
      ); })}
    </div>
  );
}

/** B: kompakte Karte in der Jetzt-Spalte */
export function AllDayCard({ list, day }: { list: CalendarEvent[]; day: Date }) {
  const { members, openEvent } = useApp();
  if (!list.length) return null;
  return (
    <div className="ad-card">
      <h3 className="dn-label">{isToday(day) ? "Heute ganztägig" : "Ganztägig"}</h3>
      {list.map((e) => { const note = spanNote(e, day); return (
        <button key={e.id} className="ad-row press" style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
          <i className="ad-dot" /><b>{e.title}</b>{note && <span className="ad-note">{note}</span>}<Faces e={e} />
        </button>
      ); })}
    </div>
  );
}

/** C: Textzeile im Kopf */
export function AllDayLine({ list, day }: { list: CalendarEvent[]; day: Date }) {
  const { members, openEvent } = useApp();
  if (!list.length) return null;
  return (
    <p className="ad-line">
      <span className="ad-line-date">{fmt(day, 'EEEE, d. MMMM')}</span>
      {list.map((e) => { const note = spanNote(e, day); return (
        <button key={e.id} className="ad-line-item press" style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
          <i className="ad-dot" />{e.title}{note && <span className="ad-note"> ({note})</span>}
        </button>
      ); })}
    </p>
  );
}
