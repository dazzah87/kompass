import { useState } from 'react';
import { ArrowLeftToLine, Backpack, CalendarRange, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalView } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTimetables } from '../../hooks';
import { VIEW_LABEL, fmt, periodLabel, periodStart, shiftPeriod } from '../../lib/date';
import { Popover } from '../ui';

/** Heute, Ansicht waehlen, zurueck, Zeitraum-Pillen (aktuell + die naechsten). */
export function CalendarControls() {
  const { cal, setCal, compact, settings, canManage } = useApp();
  const plans = useTimetables();
  const showSchool = canManage || (plans.data?.length ?? 0) > 0;
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const views: CalView[] = ['week', '2week', 'month'];
  const pills = [0, 1, 2].slice(0, compact ? 1 : 3).map((i) => shiftPeriod(cal.mode, cal.anchor, i));
  const atToday = +periodStart(cal.mode, cal.anchor) === +periodStart(cal.mode, new Date());
  const weekish = cal.mode !== 'month';
  // Kalenderwoche nur in der aktuellen Pille, damit die folgenden kurz bleiben
  const label = (d: Date, i: number) => (i === 0 && settings.calendar.showWeekNumbers && weekish && !compact ? `KW ${fmt(periodStart(cal.mode, d), 'I')} · ` : '') + (compact && cal.mode === 'month' ? fmt(d, 'MMM yyyy') : periodLabel(cal.mode, d));
  return (
    <div className="hdr-ctrl">
      <button className={`ctl press${atToday ? '' : ' hl'}`} onClick={() => setCal({ anchor: new Date() })} aria-label="Heute">
        <ArrowLeftToLine size={18} />{!compact && 'Heute'}
      </button>
      {showSchool && (
        <button className={`ctl press school-toggle${cal.school ? ' on' : ''}`} onClick={() => setCal({ school: !cal.school })} aria-pressed={cal.school} aria-label="Stundenplan">
          <Backpack size={18} />{!compact && cal.school && 'Stundenplan'}
        </button>
      )}
      {!cal.school && (
        <button className="ctl press" onClick={(e) => setMenu(e.currentTarget)} aria-label="Ansicht">
          <CalendarRange size={18} />{!compact && <> {VIEW_LABEL[cal.mode]} <ChevronDown size={14} /></>}
        </button>
      )}
      <button className="ctl press" onClick={() => setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, -1) })} aria-label="Zurück"><ChevronLeft size={18} /></button>
      <button className="ctl press" onClick={() => setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, 1) })} aria-label="Weiter"><ChevronRight size={18} /></button>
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
