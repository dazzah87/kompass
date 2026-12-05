import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useNow } from '../../hooks';
import { eventColor, fmt, memberOf } from '../../lib/date';
import { leftText, nowAndNext, soonText } from '../../lib/nowNext';
import { cssVars } from '../ui';

/** „Jetzt & gleich“ neben der Tagesansicht (heute, iPad/Rechner): was läuft, was heute noch kommt. Antippen öffnet den Termin. */
export function NowPanel({ events }: { events: CalendarEvent[] }) {
  const { members, openEvent } = useApp();
  const now = useNow(30_000);
  const { running, next } = nowAndNext(events, now);
  const who = (e: CalendarEvent) =>
    e.memberIds.length ? e.memberIds.map((id) => memberOf(members, id)?.name).filter(Boolean).join(', ') : 'Familie';
  const item = (e: CalendarEvent, note: string, live = false) => (
    <button key={e.id} className={`now-item press${live ? ' live' : ''}`} style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
      <span className="now-time">{fmt(new Date(e.start), 'HH:mm')} – {fmt(new Date(e.end), 'HH:mm')}</span>
      <b>{e.title}</b>
      <span className="hint">{who(e)}{e.location && ` · ${e.location}`}</span>
      {note && <span className={live ? 'now-left' : 'now-soon'}>{note}</span>}
    </button>
  );
  return (
    <aside className="now-panel scroll" aria-label="Jetzt und gleich">
      <h3>Jetzt</h3>
      {running.length ? running.map((e) => item(e, `Läuft · ${leftText(e, now)}`, true)) : <p className="hint">Gerade kein Termin</p>}
      <h3>Gleich</h3>
      {next.length ? next.map((e) => item(e, soonText(e, now))) : <p className="hint">Heute steht nichts mehr an</p>}
    </aside>
  );
}
