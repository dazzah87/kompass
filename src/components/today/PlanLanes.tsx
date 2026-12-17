// Familien-Fahrplan: je Person eine Bahn über den Tag, heute mit roter „Jetzt“-Nadel. Termine für alle in einer eigenen Bahn.
import { Users } from 'lucide-react';
import type { CalendarEvent, Member } from '../../../shared/types';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { hourSpan, laneRows, timedOn, whereabouts } from '../../lib/today';
import { Avatar, cssVars } from '../ui';

const hm = (iso: string) => fmt(new Date(iso), 'HH:mm');

/** Was steht unter dem Namen: „bis 13:15 · Schule“, „ab 15:30 · Zahnarzt“, „frei“ */
function status(id: string, events: CalendarEvent[], now: Date, onDay: CalendarEvent[], live: boolean): string {
  if (!live) {
    const first = onDay.find((e) => e.memberIds.includes(id));
    return first ? `ab ${hm(first.start)} · ${first.title}` : 'nichts geplant';
  }
  const w = whereabouts(id, events, now);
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

interface Props {
  events: CalendarEvent[];
  day: Date;
  now: Date;
  live: boolean;
}

export function PlanLanes({ events, day, now, live }: Props) {
  const { members, openEvent } = useApp();
  const onDay = timedOn(events, day);
  const { from, to } = hourSpan(onDay, day);
  const pos = (iso: string | Date) => Math.min(1, Math.max(0, ((+new Date(iso) - +day) / 3_600_000 - from) / (to - from)));
  const family = onDay.filter((e) => e.memberIds.length === 0);
  const lanes: Lane[] = [
    ...members.map((m) => ({ key: m.id, member: m, name: m.name, list: onDay.filter((e) => e.memberIds.includes(m.id)) })),
    ...(family.length ? [{ key: 'family', name: 'Alle', list: family }] : []),
  ];
  const hours = Array.from({ length: Math.floor((to - from) / 2) + 1 }, (_, i) => from + i * 2);
  const needle = live ? pos(now) : 0;
  return (
    <div className="hb-lanes" style={cssVars({ '--cols': to - from })}>
      <div className="hb-scale" aria-hidden>
        {hours.map((h) => (
          <span key={h} style={cssVars({ '--x': (h - from) / (to - from) })}>
            {h}
          </span>
        ))}
      </div>
      {lanes.map((l) => {
        const { row, rows } = laneRows(l.list);
        return (
          <div className="hb-lane" key={l.key} style={cssVars({ '--c': l.member?.color ?? 'var(--family)', '--rows': rows })}>
            <div className="hb-lane-who">
              {l.member ? (
                <Avatar member={l.member} size={44} />
              ) : (
                <span className="hb-lane-fam">
                  <Users size={24} aria-hidden />
                </span>
              )}
              <span className="hb-lane-name">
                <b>{l.name}</b>
                {l.member && <span className="hb-lane-status">{status(l.key, events, now, onDay, live)}</span>}
              </span>
            </div>
            <div className="hb-track">
              {l.list.map((e) => {
                const a = pos(e.start);
                const b = pos(e.end);
                if (b <= a) return null;
                const on = live && Date.parse(e.start) <= +now && Date.parse(e.end) > +now;
                const past = live && Date.parse(e.end) <= +now;
                // kurze Termine (bis 75 Min.): nur der Titel, etwas kleiner
                const short = Date.parse(e.end) - Date.parse(e.start) <= 75 * 60_000;
                return (
                  <button
                    key={e.id}
                    className={`hb-bar press${on ? ' on' : ''}${past ? ' past' : ''}${short ? ' short' : ''}`}
                    style={cssVars({ '--a': a, '--w': b - a, '--r': row.get(e.id) ?? 0 })}
                    onClick={() => openEvent(e)}
                    aria-label={`${hm(e.start)} bis ${hm(e.end)}, ${e.title}`}
                  >
                    <b>{e.title}</b>
                    <span>
                      {hm(e.start)}–{hm(e.end)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {needle > 0 && needle < 1 && (
        <div
          className={`hb-needle${needle > 0.92 ? ' end' : needle < 0.08 ? ' start' : ''}`}
          style={cssVars({ '--x': needle })}
          role="img"
          aria-label={`Jetzt, ${fmt(now, 'HH:mm')}`}
        >
          <span>{fmt(now, 'HH:mm')}</span>
        </div>
      )}
    </div>
  );
}
