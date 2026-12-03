import { useState } from 'react';
import { ArrowLeftToLine, CalendarRange, ChevronDown, ChevronLeft } from 'lucide-react';
import type { CalView } from '../../../shared/types';
import { useApp } from '../../ctx';
import { VIEW_LABEL, fmt, periodLabel, periodStart, shiftPeriod } from '../../lib/date';
import { Popover } from '../ui';

/** Heute, Ansicht waehlen, zurueck, Zeitraum-Pillen (aktuell + die naechsten). */
export function CalendarControls() {
  const { cal, setCal, compact, weekStart: ws, settings } = useApp();
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const views: CalView[] = compact ? ['agenda', 'day', '3day', 'month'] : ['agenda', 'day', '3day', 'workweek', 'week', 'month'];
  const pills = [0, 1, 2].slice(0, compact ? 1 : 3).map((i) => shiftPeriod(cal.mode, cal.anchor, i, ws));
  const atToday = +periodStart(cal.mode, cal.anchor, ws) === +periodStart(cal.mode, new Date(), ws);
  const weekish = cal.mode === 'week' || cal.mode === 'workweek';
  // Kalenderwoche nur in der aktuellen Pille, damit die folgenden kurz bleiben
  const label = (d: Date, i: number) => (i === 0 && settings.calendar.showWeekNumbers && weekish && !compact ? `KW ${fmt(periodStart(cal.mode, d, ws), 'I')} · ` : '') + periodLabel(cal.mode, d, ws);
  return (
    <div className="hdr-ctrl">
      <button className={`ctl press${atToday ? '' : ' hl'}`} onClick={() => setCal({ anchor: new Date() })} aria-label="Heute">
        <ArrowLeftToLine size={18} />{!compact && 'Heute'}
      </button>
      <button className="ctl press" onClick={(e) => setMenu(e.currentTarget)} aria-label="Ansicht">
        <CalendarRange size={18} /> {VIEW_LABEL[cal.mode]} <ChevronDown size={14} />
      </button>
      <button className="ctl press" onClick={() => setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, -1, ws) })} aria-label="Zurück"><ChevronLeft size={18} /></button>
      <div className="pills">
        {pills.map((p, i) => (
          <button key={+p} className={`pill press${i === 0 ? ' on' : ''}`} onClick={() => setCal({ anchor: p })}>{label(p, i)}</button>
        ))}
      </div>
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)}>
          {views.map((m) => (
            <button key={m} className={`menu-item${cal.mode === m ? ' on' : ''}`} onClick={() => { setCal({ mode: m }); setMenu(null); }}>{VIEW_LABEL[m]}</button>
          ))}
        </Popover>
      )}
    </div>
  );
}
