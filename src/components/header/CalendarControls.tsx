import { useState } from 'react';
import { CalendarRange, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalView } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useMedia } from '../../hooks';
import { VIEW_LABEL, headerLabel, periodStart, shiftPeriod } from '../../lib/date';
import { Popover } from '../ui';

const VIEWS: CalView[] = ['day', 'week', '2week', 'month'];

/** Zweite Zeile der Kopfzeile: Heute, Ansicht (Umschalter; am iPhone Menü) und ‹ Zeitraum ›. */
export function CalendarControls() {
  const { cal, setCal, compact, settings } = useApp();
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const atToday = +periodStart(cal.mode, cal.anchor) === +periodStart(cal.mode, new Date());
  // iPad hochkant/kleineres iPad: kurzer Zeitraum (30.11.–6.12. · KW 49), sonst passt die Zeile nicht
  const narrow = useMedia('(max-width: 1050px)');
  const label = headerLabel(cal.mode, cal.anchor, narrow, settings.calendar.showWeekNumbers && !compact); // iPhone: kein Platz für die KW
  const [range, kw] = label.split(' · KW ');
  const step = (n: number) => setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, n) });
  return (
    <div className="hdr-ctrl">
      <button className={`ctl press${atToday ? '' : ' hl'}`} onClick={() => setCal({ anchor: new Date() })} aria-label="Heute">
        Heute
      </button>
      {!cal.school && !compact && (
        <div className="seg" role="tablist" aria-label="Ansicht">
          {VIEWS.map((m) => (
            <button key={m} role="tab" aria-selected={cal.mode === m} className="press" onClick={() => setCal({ mode: m })}>{VIEW_LABEL[m]}</button>
          ))}
        </div>
      )}
      {!cal.school && compact && (
        <button className="ctl press" onClick={(e) => setMenu(e.currentTarget)} aria-label="Ansicht" aria-haspopup="menu">
          <CalendarRange size={18} /><ChevronDown size={14} />
        </button>
      )}
      <div className="period">
        <button className="ctl press" onClick={() => step(-1)} aria-label="Zurück"><ChevronLeft size={20} /></button>
        <div className="pills">
          <span className="pill on" aria-live="polite"><span>{range}{kw && <span className="kw"> · KW {kw}</span>}</span></span>
        </div>
        <button className="ctl press" onClick={() => step(1)} aria-label="Weiter"><ChevronRight size={20} /></button>
      </div>
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)}>
          <div role="menu" aria-label="Ansicht wählen">
            {VIEWS.map((m) => (
              <button key={m} role="menuitemradio" aria-checked={cal.mode === m} className={`menu-item${cal.mode === m ? ' on' : ''}`} onClick={() => { setCal({ mode: m }); setMenu(null); }}>{VIEW_LABEL[m]}</button>
            ))}
          </div>
        </Popover>
      )}
    </div>
  );
}
