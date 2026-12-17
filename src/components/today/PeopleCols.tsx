// Variante 3 „Je Person“: eine Spalte pro Person – was gerade läuft, was als Nächstes kommt, was danach noch ansteht.
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { leftText, soonText } from '../../lib/nowNext';
import { personDay } from '../../lib/today';
import { Avatar, cssVars } from '../ui';
import type { TodayData } from './TodayView';

const hm = (iso: string) => fmt(new Date(iso), 'HH:mm');

function Item({ e, note, strong }: { e: CalendarEvent; note: string; strong?: boolean }) {
  const { openEvent } = useApp();
  return (
    <button className={`pc-item press${strong ? ' strong' : ''}`} onClick={() => openEvent(e)}>
      <span className="pc-note">{note}</span>
      <b>{e.title}</b>
    </button>
  );
}

export function PeopleCols({ now, day, evening, events }: TodayData) {
  const { members } = useApp();
  return (
    <div className="pc" style={cssVars({ '--n': members.length })}>
      {members.map((m) => {
        const p = personDay(m.id, events, day, evening ? day : now);
        const empty = !p.running.length && !p.next;
        return (
          <section key={m.id} className="pc-col" style={cssVars({ '--c': m.color })} aria-label={m.name}>
            <header className="pc-who">
              <Avatar member={m} size={56} />
              <b>{m.name}</b>
            </header>
            {p.running.map((e) => (
              <Item key={e.id} e={e} note={`Jetzt · ${leftText(e, now)}`} strong />
            ))}
            {p.next && (
              <Item
                e={p.next}
                note={evening ? `Morgen ${hm(p.next.start)}` : `${hm(p.next.start)} · ${soonText(p.next, now)}`}
                strong={!p.running.length}
              />
            )}
            {p.later.length > 0 && (
              <ul className="pc-later">
                {p.later.map((e) => (
                  <li key={e.id}>
                    <time>{hm(e.start)}</time> {e.title}
                  </li>
                ))}
              </ul>
            )}
            {empty && <p className="pc-free">{evening ? 'Morgen frei' : 'Frei'}</p>}
          </section>
        );
      })}
    </div>
  );
}
