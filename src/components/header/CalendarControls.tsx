import { CalendarRange, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalView } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useMedia, usePopoverAnchor } from '../../hooks';
import { VIEW_LABEL, headerLabel, periodStart, shiftPeriod } from '../../lib/date';
import { periodGhost } from '../../lib/periodGhost';
import { Popover } from '../overlays';
import { schoolToday } from '../../lib/schoolWeek';

const VIEWS: CalView[] = ['day', 'week', '2week', 'month'];

/** Zweite Zeile der Kopfzeile: Heute, Ansicht (Umschalter; am iPhone Menü) und ‹ Zeitraum ›. */
export function CalendarControls() {
  const { cal, setCal, compact, settings } = useApp();
  const menu = usePopoverAnchor();
  const atToday =
    +periodStart(cal.mode, cal.anchor, cal.from) === +periodStart(cal.mode, cal.school ? schoolToday(new Date()) : new Date(), cal.from);
  // iPad hochkant/kleineres iPad: kurzer Zeitraum (30.11.–6.12. · KW 49), sonst passt die Zeile nicht
  const narrow = useMedia('(max-width: 1050px)');
  const weekNo = settings.calendar.showWeekNumbers && !compact; // iPhone: kein Platz für die KW
  const label = headerLabel(cal.mode, cal.anchor, narrow, weekNo, cal.from);
  const [range, kw] = label.split(' · KW ');
  const step = (n: number) => setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, n, cal.from) });
  return (
    <div className="hdr-ctrl">
      <button className={`ctl press${atToday ? '' : ' hl'}`} onClick={() => setCal({ anchor: new Date() })} aria-label="Heute">
        Heute
      </button>
      {!cal.school && !compact && (
        <div className="seg" role="tablist" aria-label="Ansicht">
          {VIEWS.map((m) => (
            <button key={m} role="tab" aria-selected={cal.mode === m} className="press" onClick={() => setCal({ mode: m })}>
              {VIEW_LABEL[m]}
            </button>
          ))}
        </div>
      )}
      {!cal.school && compact && (
        <button
          className="ctl press"
          onPointerDown={menu.onPointerDown}
          onClick={menu.toggle}
          aria-label="Ansicht"
          aria-expanded={!!menu.anchor}
        >
          <CalendarRange size={20} />
          <ChevronDown size={14} />
        </button>
      )}
      <div className="period">
        <button className="ctl press" onClick={() => step(-1)} aria-label="Zurück">
          <ChevronLeft size={20} />
        </button>
        <div className="pills">
          <span className="pill on" aria-live="polite">
            {/* iPhone: Zeitraum füllt ohnehin die Zeile, kein Platzhalter nötig */}
            <span className="period-fit" data-ghost={compact ? '' : periodGhost(cal.mode, narrow, weekNo)}>
              <span>
                {range}
                {kw && <span className="kw"> · KW {kw}</span>}
              </span>
            </span>
          </span>
        </div>
        <button className="ctl press" onClick={() => step(1)} aria-label="Weiter">
          <ChevronRight size={20} />
        </button>
      </div>
      {menu.anchor && (
        <Popover anchor={menu.anchor} onClose={menu.close}>
          <div role="group" aria-label="Ansicht wählen">
            {VIEWS.map((m) => (
              <button
                key={m}
                aria-pressed={cal.mode === m}
                className={`menu-item${cal.mode === m ? ' on' : ''}`}
                onClick={() => {
                  setCal({ mode: m });
                  menu.close();
                }}
              >
                {VIEW_LABEL[m]}
              </button>
            ))}
          </div>
        </Popover>
      )}
    </div>
  );
}
