// Familien-Fahrplan: je Person eine Bahn über den Tag (7–21 Uhr), die rote Nadel zeigt jetzt.
import type { CalendarEvent, Member } from '../../../shared/types';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { timedOn, whereabouts } from '../../lib/today';
import { Avatar, cssVars } from '../ui';

const FROM = 7;
const TO = 21;
const pos = (d: Date, day: Date) => {
  const h = (d.getTime() - day.getTime()) / 3_600_000;
  return Math.min(1, Math.max(0, (h - FROM) / (TO - FROM)));
};
const hm = (iso: string) => fmt(new Date(iso), 'HH:mm');

/** Was steht neben dem Namen: „bis 13:15 · Schule“, „ab 15:30 · Zahnarzt“, „frei“ */
function status(m: Member, events: CalendarEvent[], now: Date, day: Date, live: boolean): string {
  if (!live) {
    const first = timedOn(events, day).find((e) => e.memberIds.length === 0 || e.memberIds.includes(m.id));
    return first ? `ab ${hm(first.start)} · ${first.title}` : 'nichts geplant';
  }
  const w = whereabouts(m.id, events, now);
  if (w.kind === 'busy') return `bis ${hm(w.e.end)} · ${w.e.title}`;
  if (w.kind === 'next') return `ab ${hm(w.e.start)} · ${w.e.title}`;
  return 'frei';
}

export function Lanes({ events, day, now, live }: { events: CalendarEvent[]; day: Date; now: Date; live: boolean }) {
  const { members, openEvent } = useApp();
  const hours = Array.from({ length: (TO - FROM) / 2 + 1 }, (_, i) => FROM + i * 2);
  return (
    <section className="lanes" aria-label={live ? 'Wer ist wo' : 'Wer hat was'}>
      <div className="lanes-scale" aria-hidden>
        {hours.map((h) => (
          <span key={h} style={cssVars({ '--x': (h - FROM) / (TO - FROM) })}>
            {h}
          </span>
        ))}
      </div>
      {members.map((m) => {
        const mine = events.filter((e) => !e.allDay && e.memberIds.includes(m.id));
        return (
          <div className="lane" key={m.id} style={cssVars({ '--c': m.color })}>
            <div className="lane-who">
              <Avatar member={m} size={44} />
              <span>
                <b>{m.name}</b>
                <span className="lane-status">{status(m, events, now, day, live)}</span>
              </span>
            </div>
            <div className="lane-track">
              {mine.map((e) => {
                const a = pos(new Date(e.start), day);
                const b = pos(new Date(e.end), day);
                if (b <= a) return null;
                const on = live && Date.parse(e.start) <= +now && Date.parse(e.end) > +now;
                return (
                  <button
                    key={e.id}
                    className={`lane-ev press${on ? ' on' : ''}`}
                    style={cssVars({ '--a': a, '--w': b - a })}
                    onClick={() => openEvent(e)}
                    aria-label={`${hm(e.start)} ${e.title}`}
                  >
                    <span>{e.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {live && pos(now, day) > 0 && pos(now, day) < 1 && (
        <div className="lanes-now" style={cssVars({ '--x': pos(now, day) })} aria-hidden />
      )}
    </section>
  );
}
