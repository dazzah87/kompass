import { useLayoutEffect, useMemo, useRef } from 'react';
import { addMinutes, isSameDay, isSameMonth, isWeekend, startOfDay } from 'date-fns';
import { Plus } from 'lucide-react';
import type { CalendarEvent, Member } from '../../shared/types';
import { matches, useApp } from '../ctx';
import { useEvents, useNow } from '../hooks';
import { colorOf, dayKey, eventsOn, fmt, initialOf, periodDays, shiftPeriod } from '../lib/date';
import { HOUR_PX } from '../lib/prefs';
import { allDayBars, layoutDay } from '../lib/layout';
import { cssVars } from './ui';

function Block({ e, members, style, short, past, onOpen }: { e: CalendarEvent; members: Member[]; style: React.CSSProperties; short: boolean; past: boolean; onOpen: () => void }) {
  return (
    <button className={`blk press${short ? ' short' : ''}${past ? ' past' : ''}`} style={{ ...style, ...cssVars({ '--c': colorOf(members, e.memberId) }) }}
      onClick={(ev) => { ev.stopPropagation(); onOpen(); }}>
      <span className="bt">{e.title}</span>
      <span className="bm">{fmt(new Date(e.start), 'HH:mm')} – {fmt(new Date(e.end), 'HH:mm')}</span>
      {!short && <span className="badge">{initialOf(members, e.memberId)}</span>}
    </button>
  );
}

function TimeGrid({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { members, openEvent, setCal, cal, settings, prefs, weekStart } = useApp();
  const now = useNow(60_000);
  const body = useRef<HTMLDivElement>(null);
  const H = HOUR_PX[prefs.density];
  const { dayStart: from, dayEnd: to, dimPast } = settings.calendar;
  const hours = to - from;
  const n = days.length;
  const bars = useMemo(() => allDayBars(events, days), [events, days]);

  // Beim Oeffnen zur sinnvollen Uhrzeit scrollen (morgens ab 6 Uhr, sonst etwas vor jetzt)
  const firstKey = dayKey(days[0]);
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    // Morgens oben beginnen, spaeter am Tag die aktuelle Uhrzeit sichtbar halten
    el.scrollTop = Math.max(0, now.getHours() - 2 - from) * H;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Blaettern/Ansichtswechsel scrollen
  }, [firstKey, n, H]);

  // Wischen: links/rechts blaettert
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (e: React.TouchEvent) => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    const dx = e.changedTouches[0].clientX - t.x;
    const dy = e.changedTouches[0].clientY - t.y;
    if (Math.abs(dx) > 90 && Math.abs(dy) < 50) setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, dx < 0 ? 1 : -1, weekStart) });
  };

  const newAt = (day: Date, e: React.MouseEvent<HTMLDivElement>) => {
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const minutes = from * 60 + Math.floor((y / H) * 2) * 30;
    openEvent({ start: addMinutes(startOfDay(day), minutes) });
  };

  return (
    <div className="tg" style={cssVars({ '--n': n, '--hour': `${H}px`, '--hours': hours })} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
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
            <button key={e.id} className="adbar press" style={{ gridColumn: `${col} / span ${span}`, ...cssVars({ '--c': colorOf(members, e.memberId) }) }} onClick={() => openEvent(e)}>
              <span>{e.title}</span><span className="badge">{initialOf(members, e.memberId)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="tg-body" ref={body}>
        <div className="tg-inner">
          <div className="tg-cols">
            <div className="hours">
              {Array.from({ length: hours - 1 }, (_, i) => from + i + 1).map((h) => <span key={h} style={{ top: (h - from) * H }}>{h}</span>)}
            </div>
            {days.map((d) => {
              const placed = layoutDay(events, d, H, from, to);
              const today = isSameDay(d, now);
              return (
                <div key={dayKey(d)} className={`tcol${isWeekend(d) ? ' weekend' : ''}`} onClick={(e) => newAt(d, e)}>
                  {placed.map((p) => (
                    <Block key={p.e.id + dayKey(d)} e={p.e} members={members} onOpen={() => openEvent(p.e)} short={p.height < 44} past={dimPast && p.endMs < +now}
                      style={cssVars({ '--top': `${p.top}px`, '--h': `${p.height - 2}px`, '--l': p.lane / p.lanes, '--w': 1 / p.lanes })} />
                  ))}
                  {today && now.getHours() >= from && now.getHours() < to && (
                    <div className="nowline" style={{ top: ((+now - +startOfDay(now)) / 3600_000 - from) * H }} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function MonthGrid({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { members, cal, setCal, openEvent } = useApp();
  const now = useNow(60_000);
  const rows = days.length / 7;
  const max = rows > 5 ? 3 : 4;
  return (
    <div className="month" style={cssVars({ '--rows': rows })}>
      {days.slice(0, 7).map((d) => <div className="mhead" key={'h' + dayKey(d)}>{fmt(d, 'EEEE')}</div>)}
      {days.map((day) => {
        const ev = eventsOn(events, day);
        return (
          <div key={dayKey(day)} role="button" tabIndex={0}
            className={`mcell${isSameMonth(day, cal.anchor) ? '' : ' other'}${isSameDay(day, now) ? ' today' : ''}`}
            onClick={() => setCal({ anchor: day, mode: 'day' })}>
            <span className="d">{fmt(day, 'd')}</span>
            {ev.slice(0, max).map((e) => (
              <button key={e.id} className="mchip" style={cssVars({ '--c': colorOf(members, e.memberId) })} onClick={(x) => { x.stopPropagation(); openEvent(e); }}>
                {!e.allDay && <b>{fmt(new Date(e.start), 'HH:mm')} </b>}{e.title}
              </button>
            ))}
            {ev.length > max && <span className="mmore">+{ev.length - max} weitere</span>}
          </div>
        );
      })}
    </div>
  );
}

export function CalendarView() {
  const { filter, cal, weekStart } = useApp();
  const days = useMemo(() => periodDays(cal.mode, cal.anchor, weekStart), [cal.mode, cal.anchor, weekStart]);
  const events = useEvents(days[0], days[days.length - 1]);
  const list = useMemo(() => (events.data ?? []).filter((e) => matches(filter, e.memberId)), [events.data, filter]);
  if (events.isError && !events.data) return <div className="empty">Termine konnten nicht geladen werden.</div>;
  return cal.mode === 'month' ? <MonthGrid days={days} events={list} /> : <TimeGrid days={days} events={list} />;
}
