import { useState } from 'react';
import { ArrowLeftToLine, CalendarRange, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalView } from '../../../shared/types';
import { useApp } from '../../ctx';
import { VIEW_LABEL, fmt, periodLabel, periodStart, shiftPeriod } from '../../lib/date';
import { Popover } from '../ui';

/** Heute, Ansicht waehlen, zurueck/weiter und der angezeigte Zeitraum (nur der aktuelle – blaettern per Pfeil). */
export function CalendarControls() {
  const { cal, setCal, compact, settings } = useApp();
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const views: CalView[] = ['day', 'week', '2week', 'month'];
  const atToday = +periodStart(cal.mode, cal.anchor) === +periodStart(cal.mode, new Date());
  const weekish = cal.mode !== 'month';
  const label = (settings.calendar.showWeekNumbers && weekish && !compact ? `KW ${fmt(periodStart(cal.mode, cal.anchor), 'I')} · ` : '') + periodLabel(cal.mode, cal.anchor, compact);
  return (
    <div className="hdr-ctrl">
      <button className={`ctl press${atToday ? '' : ' hl'}`} onClick={() => setCal({ anchor: new Date() })} aria-label="Heute">
        <ArrowLeftToLine size={18} />{!compact && 'Heute'}
      </button>
      {!cal.school && (
        <button className="ctl press" onClick={(e) => setMenu(e.currentTarget)} aria-label="Ansicht">
          <CalendarRange size={18} />{!compact && <> {VIEW_LABEL[cal.mode]} <ChevronDown size={14} /></>}
        </button>
      )}
      <button className="ctl press" onClick={() => setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, -1) })} aria-label="Zurück"><ChevronLeft size={18} /></button>
      <button className="ctl press" onClick={() => setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, 1) })} aria-label="Weiter"><ChevronRight size={18} /></button>
      <div className="pills">
        <span className="pill on" aria-live="polite">{label}</span>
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
