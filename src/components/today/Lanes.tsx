// Familien-Fahrplan: je Person eine Bahn über den Tag (7–21 Uhr), die rote Nadel zeigt jetzt. Termine für alle in einer eigenen Bahn.
import { Users } from 'lucide-react';
import type { CalendarEvent, Member } from '../../../shared/types';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { soonText } from '../../lib/nowNext';
import { laneRows, nextGroup, timedOn, whereabouts } from '../../lib/today';
import { Avatar, cssVars } from '../ui';
import type { TodayData } from './TodayView';

const FROM = 7;
const TO = 21;
const pos = (d: Date, day: Date) => {
  const h = (d.getTime() - day.getTime()) / 3_600_000;
  return Math.min(1, Math.max(0, (h - FROM) / (TO - FROM)));
};
const hm = (iso: string) => fmt(new Date(iso), 'HH:mm');

/** Was steht neben dem Namen: „bis 13:15 · Schule“, „ab 15:30 · Zahnarzt“, „frei“ */
function status(id: string, events: CalendarEvent[], now: Date, day: Date, live: boolean): string {
  if (!live) {
    const first = timedOn(events, day).find((e) => e.memberIds.includes(id));
    return first ? `ab ${hm(first.start)} · ${first.title}` : 'nichts geplant';
  }
  const w = whereabouts(
    id,
    events.filter((e) => e.memberIds.length > 0),
    now,
  );
  if (w.kind === 'busy') return `bis ${hm(w.e.end)} · ${w.e.title}`;
  if (w.kind === 'next') return `ab ${hm(w.e.start)} · ${w.e.title}`;
  return 'frei';
}

interface Lane {
  key: string;
  member?: Member;
  name: string;
  list: CalendarEvent[];
}

export function Lanes({ events, day, now, evening, big }: TodayData & { big?: boolean }) {
  const { members, openEvent } = useApp();
  const live = !evening;
  const onDay = timedOn(events, day);
  const soon = new Set(big && live ? nextGroup(events, day, now).map((e) => e.id) : []);
  const family = onDay.filter((e) => e.memberIds.length === 0);
  const lanes: Lane[] = [
    ...members.map((m) => ({ key: m.id, member: m, name: m.name, list: onDay.filter((e) => e.memberIds.includes(m.id)) })),
    ...(family.length ? [{ key: 'family', name: 'Alle', list: family }] : []),
  ];
  const hours = Array.from({ length: (TO - FROM) / 2 + 1 }, (_, i) => FROM + i * 2);
  const needle = live ? pos(now, day) : 0;
  return (
    <section className={`lanes${big ? ' big' : ''}`} aria-label={live ? 'Wer ist wo' : 'Wer hat morgen was'}>
      <div className="lanes-scale" aria-hidden>
        {hours.map((h) => (
          <span key={h} style={cssVars({ '--x': (h - FROM) / (TO - FROM) })}>
            {h}
          </span>
        ))}
      </div>
      {lanes.map((l) => {
        const { row, rows } = laneRows(l.list);
        return (
          <div className="lane" key={l.key} style={cssVars({ '--c': l.member?.color ?? 'var(--family)', '--rows': rows })}>
            <div className="lane-who">
              {l.member ? (
                <Avatar member={l.member} size={big ? 52 : 44} />
              ) : (
                <span className="lane-fam" style={cssVars({ '--s': `${big ? 52 : 44}px` })}>
                  <Users size={24} aria-hidden />
                </span>
              )}
              <span>
                <b>{l.name}</b>
                {l.member && <span className="lane-status">{status(l.key, events, now, day, live)}</span>}
              </span>
            </div>
            <div className="lane-track">
              {l.list.map((e) => {
                const a = pos(new Date(e.start), day);
                const b = pos(new Date(e.end), day);
                if (b <= a) return null;
                const on = live && Date.parse(e.start) <= +now && Date.parse(e.end) > +now;
                return (
                  <button
                    key={e.id}
                    className={`lane-ev press${on ? ' on' : ''}${soon.has(e.id) ? ' soon' : ''}`}
                    style={cssVars({ '--a': a, '--w': b - a, '--r': row.get(e.id) ?? 0 })}
                    onClick={() => openEvent(e)}
                    aria-label={`${hm(e.start)} ${e.title}`}
                  >
                    <span className="lane-title">{e.title}</span>
                    {big && <span className="lane-time">{soon.has(e.id) ? soonText(e, now) : `${hm(e.start)}–${hm(e.end)}`}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {needle > 0 && needle < 1 && <div className="lanes-now" style={cssVars({ '--x': needle })} aria-hidden />}
    </section>
  );
}
