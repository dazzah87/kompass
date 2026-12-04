import { useLayoutEffect, useMemo, useRef } from 'react';
import { addMinutes, isSameDay, isWeekend, startOfDay } from 'date-fns';
import { Plus, Repeat } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useNow } from '../../hooks';
import { dayKey, eventColor, fmt } from '../../lib/date';
import { allDayBars, layoutDay } from '../../lib/layout';
import { HOUR_PX } from '../../lib/prefs';
import { cssVars } from '../ui';
import { Badges } from './Badges';

/** Zeitraster fuer 1–7 Tage: Ganztaegiges oben, Termine nach Uhrzeit, rote Jetzt-Linie. */
export function TimeGrid({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { members, openEvent, settings, prefs } = useApp();
  const now = useNow(60_000);
  const body = useRef<HTMLDivElement>(null);
  const H = HOUR_PX[prefs.density];
  const { dayStart: from, dayEnd: to, dimPast } = settings.calendar;
  const n = days.length;
  const bars = useMemo(() => allDayBars(events, days), [events, days]);

  // Morgens oben beginnen, spaeter am Tag die aktuelle Uhrzeit sichtbar halten
  const firstKey = dayKey(days[0]);
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = Math.max(0, now.getHours() - 2 - from) * H;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Blaettern/Ansichtswechsel scrollen
  }, [firstKey, n, H]);

  const newAt = (day: Date, e: React.MouseEvent<HTMLDivElement>) => {
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    openEvent({ start: addMinutes(startOfDay(day), from * 60 + Math.floor((y / H) * 2) * 30) });
  };

  return (
    <div className="tg" style={cssVars({ '--n': n, '--hour': `${H}px`, '--hours': to - from })}>
      <div className="tg-cols tg-head">
        <div />
        {days.map((d) => (
          <div key={dayKey(d)} className={`dayhead${isSameDay(d, now) ? ' today' : ''}${isWeekend(d) ? ' weekend' : ''}`}>
            <span>{fmt(d, 'EEE')},</span><span className="num">{fmt(d, 'd.')}</span>
            <button className="add press" onClick={() => openEvent({ start: startOfDay(d), allDay: true })} aria-label={`Termin am ${fmt(d, 'd. MMMM')}`}><Plus size={20} /></button>
          </div>
        ))}
      </div>
      <div className="tg-cols allday-row">
        <div />
        <div className="allday" style={{ gridColumn: `2 / span ${n}` }}>
          {bars.map(({ e, col, span }) => (
            <button key={e.id} className="adbar press" style={{ gridColumn: `${col} / span ${span}`, ...cssVars({ '--c': eventColor(members, e) }) }} onClick={() => openEvent(e)}>
              <span>{e.title}</span><Badges e={e} members={members} />
            </button>
          ))}
        </div>
      </div>
      <div className="tg-body" ref={body}>
        <div className="tg-inner">
          <div className="tg-cols">
            <div className="hours">
              {Array.from({ length: to - from - 1 }, (_, i) => from + i + 1).map((h) => <span key={h} style={{ top: (h - from) * H }}>{h}</span>)}
            </div>
            {days.map((d) => (
              <div key={dayKey(d)} className={`tcol${isWeekend(d) ? ' weekend' : ''}`} onClick={(e) => newAt(d, e)}>
                {layoutDay(events, d, H, from, to).map((p) => {
                  const short = p.height < 44;
                  return (
                    <button key={p.e.id + dayKey(d)} className={`blk press${short ? ' short' : ''}${dimPast && p.endMs < +now ? ' past' : ''}`}
                      style={cssVars({ '--c': eventColor(members, p.e), '--top': `${p.top}px`, '--h': `${p.height - 2}px`, '--l': p.lane / p.lanes, '--w': 1 / p.lanes })}
                      onClick={(ev) => { ev.stopPropagation(); openEvent(p.e); }}>
                      <span className="bt">{p.e.title}</span>
                      <span className="bm">
                        {/* kurz: nur Beginn, vor dem Titel in einer Zeile (sonst abgeschnittene Zeilen) */}
                        {fmt(new Date(p.e.start), 'HH:mm')}{!short && <> – {fmt(new Date(p.e.end), 'HH:mm')}</>}
                        {p.e.local && p.e.local.repeat !== 'none' && <Repeat size={11} className="rep" aria-label="Serie" />}
                        {/* Wer ist dabei: direkt unter dem Titel, damit es auch bei langen Terminen sichtbar ist */}
                        {!short && <Badges e={p.e} members={members} inline />}
                      </span>
                    </button>
                  );
                })}
                {isSameDay(d, now) && now.getHours() >= from && now.getHours() < to && (
                  <div className="nowline" style={{ top: ((+now - +startOfDay(now)) / 3600_000 - from) * H }} />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
