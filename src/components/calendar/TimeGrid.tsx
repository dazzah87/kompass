import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { addDays, isSameDay, isWeekend, startOfDay } from 'date-fns';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useNow } from '../../hooks';
import { dayKey, eventVars, fmt } from '../../lib/date';
import { layoutDay } from '../../lib/layout';
import { allDayRows } from '../../lib/allday';
import { HOUR_PX } from '../../lib/prefs';
import { cssVars } from '../ui';
import { Badges } from './Badges';
import { useClashes } from './ClashMark';
import { TimeBlock } from './TimeBlock';
import { BizMark, useAlsoAway } from './BizMark';
import { isTrip } from '../../../shared/business';
import { canDrag } from '../../lib/drag';
import { useMoveEvent } from './useMoveEvent';
import { CrowdBlock } from './CrowdBlock';
import { EarlierHint } from './EarlierHint';
import { crowds } from '../../lib/crowd';
import { gridScrollTop, gridStartHour, timedSpans } from '../../lib/gridScroll';
import { isRunning } from '../../lib/nowNext';
import { fillHourPx, fitHours } from '../../lib/fitHours';
import { tapClosedMenu } from '../../lib/tapAway';

/** Zeitraster fuer 1–7 Tage: Ganztaegiges oben, Termine nach Uhrzeit (ziehbar), rote Jetzt-Linie. */
export function TimeGrid({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { members, openEvent, settings, prefs, canManage, canCreate } = useApp();
  const move = useMoveEvent();
  const now = useNow(60_000);
  const body = useRef<HTMLDivElement>(null);
  const { dimPast, dayStart, dayEnd } = settings.calendar;
  const n = days.length;
  // Raster nach den Terminen: mindestens „Sichtbar von–bis“ (Einstellungen → Kalender), frühere/spätere Termine erweitern es;
  // die Stunden werden so hoch, dass sie den Platz füllen
  const spans = useMemo(() => timedSpans(events, days), [events, days]);
  const showsToday = days.some((d) => isSameDay(d, now));
  const nowH = showsToday ? now.getHours() + now.getMinutes() / 60 : null;
  const nowHour = nowH === null ? null : Math.floor(nowH); // nur volle Stunden: das Raster rechnet nicht jede Minute neu
  const [from, to] = useMemo(() => fitHours(spans, nowHour, [dayStart, dayEnd]), [spans, nowHour, dayStart, dayEnd]);
  const [avail, setAvail] = useState(0);
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAvail(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = fillHourPx(to - from, avail, HOUR_PX[prefs.density]);
  // Viele Ganztags-Termine: zugeklappt mit „+N“ je Tag, Antippen klappt die Zeile auf
  const [openAll, setOpenAll] = useState(false);
  const rows = useMemo(() => allDayRows(events, days, undefined, openAll), [events, days, openAll]);
  const clashes = useClashes(events);
  const away = useAlsoAway(events, members);
  // Anordnung je Tag nur bei neuen Terminen/Tagen rechnen – nicht bei jedem Minutentakt der Jetzt-Linie
  const placed = useMemo(() => days.map((d) => crowds(layoutDay(events, d, H, from, to))), [events, days, H, from, to]);

  // Morgens oben beginnen, spaeter am Tag die aktuelle Uhrzeit sichtbar halten – ohne laufende Termine abzuschneiden.
  // Termine kommen oft erst nach dem Oeffnen: bis zum ersten eigenen Scrollen/Tippen wird nachgezogen.
  const firstKey = dayKey(days[0] ?? now);
  const touched = useRef(false);
  useLayoutEffect(() => {
    touched.current = false;
  }, [firstKey, n]);
  useLayoutEffect(() => {
    const el = body.current;
    if (!el || touched.current) return;
    el.scrollTop = gridScrollTop(gridStartHour(now.getHours() + now.getMinutes() / 60, from, spans, el.clientHeight / H), from, H);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Uhrzeit nur beim Blaettern/neuen Terminen neu bewerten
  }, [firstKey, n, H, spans, from]);
  const touch = () => {
    touched.current = true;
  };

  const newAt = (day: Date, e: React.MouseEvent<HTMLDivElement>) => {
    if (tapClosedMenu()) return; // Tippen neben ein offenes Menü schließt nur das Menü
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    // Uhrzeit setzen statt Minuten addieren: am Tag der Zeitumstellung läge der Termin sonst 1 Std. daneben
    const start = startOfDay(day);
    start.setMinutes(from * 60 + Math.floor((y / H) * 2) * 30);
    openEvent({ start });
  };

  return (
    <div className="tg" style={cssVars({ '--n': n, '--hour': `${H}px`, '--hours': to - from })}>
      <div className="tg-cols tg-head">
        <div />
        {days.map((d) => (
          <div key={dayKey(d)} className={`dayhead${isSameDay(d, now) ? ' today' : ''}${isWeekend(d) ? ' weekend' : ''}`}>
            <span className="dh-wd">{fmt(d, 'EEE')}</span>
            <span className="num">{fmt(d, 'd')}</span>
            {isSameDay(d, now) && <span className="dh-today">Heute</span>}
            {canCreate && (
              <button
                className="add press"
                onClick={() => openEvent({ start: startOfDay(d), allDay: true })}
                aria-label={`Termin am ${fmt(d, 'd. MMMM')}`}
              >
                <Plus size={20} />
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="tg-cols allday-row">
        <div className="allday-gut">
          {rows.overflow && (
            <button
              className="allday-toggle press"
              onClick={() => setOpenAll(!openAll)}
              aria-expanded={openAll}
              aria-label={openAll ? 'Ganztägige Termine zuklappen' : 'Alle ganztägigen Termine zeigen'}
            >
              {openAll ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </button>
          )}
        </div>
        <div className={`allday${openAll ? ' open' : ''}`} style={{ gridColumn: `2 / span ${n}` }}>
          {rows.bars.map(({ e, col, span, lane }) => (
            <button
              key={`${e.id} ${col}`} // derselbe Termin kann zugeklappt links und rechts von „+2“ stehen
              className={`adbar u-stripe press${isTrip(e) ? ' trip' : ''}`}
              style={{ gridColumn: `${col} / span ${span}`, gridRow: lane + 1, ...cssVars(eventVars(members, e)) }}
              onClick={() => openEvent(e)}
            >
              <span>
                <BizMark e={e} />
                {e.title}
              </span>
              <Badges e={e} members={members} />
            </button>
          ))}
          {rows.more.map(({ col, count }) => (
            <button
              key={'more' + col}
              className="admore press"
              style={{ gridColumn: col, gridRow: rows.lanes }}
              onClick={() => setOpenAll(true)}
              aria-label={`${count} weitere ganztägige Termine zeigen`}
            >
              +{count} weitere
            </button>
          ))}
        </div>
      </div>
      <div className="tg-body" ref={body} onPointerDown={touch} onTouchStart={touch} onWheel={touch} onKeyDown={touch}>
        <EarlierHint body={body} spans={spans} from={from} hourPx={H} onUse={touch} />
        <div className="tg-inner">
          <div className="tg-cols">
            <div className="hours">
              {Array.from({ length: to - from - 1 }, (_, i) => from + i + 1).map((h) => (
                <span key={h} style={{ top: (h - from) * H }}>
                  {h}
                </span>
              ))}
            </div>
            {days.map((d, i) => (
              <div
                key={dayKey(d)}
                className={`tcol${isWeekend(d) ? ' weekend' : ''}${isSameDay(d, now) ? ' today' : ''}`}
                onClick={canCreate ? (e) => newAt(d, e) : undefined}
              >
                {(() => {
                  const { single, crowds: many } = placed[i]!;
                  return (
                    <>
                      {many.map((c) => (
                        <CrowdBlock key={c.items[0]!.e.id + dayKey(d)} c={c} members={members} onOpen={openEvent} />
                      ))}
                      {single.map((p) => (
                        <TimeBlock
                          key={p.e.id + dayKey(d)}
                          p={p}
                          day={{ start: +startOfDay(d), end: +addDays(startOfDay(d), 1) }}
                          members={members}
                          hourPx={H}
                          col={i}
                          cols={n}
                          past={dimPast && p.endMs < +now}
                          running={isSameDay(d, now) && isRunning(p.e, now)}
                          clash={clashes.has(p.e.id)}
                          away={away.get(p.e.id)}
                          draggable={canDrag(p.e, canManage)}
                          onOpen={openEvent}
                          onDrop={(e, s0, e0) => void move(e, s0, e0)}
                        />
                      ))}
                    </>
                  );
                })()}
                {isSameDay(d, now) && now.getHours() >= from && now.getHours() < to && (
                  <div className="nowline" style={{ top: (now.getHours() + now.getMinutes() / 60 - from) * H }} />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
