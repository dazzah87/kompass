// iPhone: Kalender-Steuerung in einer Zeile. Der Zeitraum ist selbst der Knopf für die Ansicht (Tag, Woche, 2 Wochen,
// Monat); im Kalender („eine Zeile“) steht dort auch „Heute“, und die Personen stehen mit in der Zeile (PeopleButton.tsx).
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../../ctx';
import { usePopoverAnchor } from '../../hooks';
import { compactLabel, headerLabel, periodStart, shiftPeriod } from '../../lib/date';
import { schoolToday } from '../../lib/schoolWeek';
import { Popover } from '../overlays';
import { PeopleButton } from './PeopleButton';
import { ViewItems } from './ViewItems';

export function CompactControls({ oneRow }: { oneRow: boolean }) {
  const { cal, setCal } = useApp();
  const menu = usePopoverAnchor();
  const atToday =
    +periodStart(cal.mode, cal.anchor, cal.from) === +periodStart(cal.mode, cal.school ? schoolToday(new Date()) : new Date(), cal.from);
  // Sichtbar: KW (passt neben die Knöpfe); vorgelesen: dasselbe und der volle Zeitraum
  const range = headerLabel(cal.mode, cal.anchor, true, false, cal.from);
  const shown = compactLabel(cal.mode, cal.anchor, cal.from);
  const spoken = `Zeitraum ${shown === range ? '' : `${shown}, `}${range}`;
  const step = (n: number) => setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, n, cal.from) });
  const today = () => setCal({ anchor: new Date() });
  const hasMenu = !cal.school || oneRow;
  return (
    <div className={`hdr-ctrl compact-ctrl${oneRow ? ' one-row' : ''}`}>
      {!oneRow && (
        <button className={`ctl press${atToday ? '' : ' hl'}`} onClick={today} aria-label="Heute">
          Heute
        </button>
      )}
      <button
        className={`ctl press period-btn${oneRow && !atToday ? ' hl' : ''}`}
        onPointerDown={hasMenu ? menu.onPointerDown : undefined}
        onClick={hasMenu ? menu.toggle : undefined}
        aria-label={hasMenu ? `${spoken} – Ansicht wählen` : spoken}
        aria-expanded={hasMenu ? !!menu.anchor : undefined}
        aria-live="polite"
      >
        <span className="period-text">{shown}</span>
        {hasMenu && <ChevronDown size={16} aria-hidden />}
      </button>
      <button className="ctl press" onClick={() => step(-1)} aria-label="Zurück">
        <ChevronLeft size={20} />
      </button>
      <button className="ctl press" onClick={() => step(1)} aria-label="Weiter">
        <ChevronRight size={20} />
      </button>
      {oneRow && <PeopleButton />}
      {menu.anchor && (
        <Popover anchor={menu.anchor} onClose={menu.close}>
          <div role="group" aria-label="Ansicht wählen">
            {oneRow && (
              <button
                className="menu-item"
                onClick={() => {
                  today();
                  menu.close();
                }}
              >
                Heute
              </button>
            )}
            {!cal.school && <ViewItems onDone={menu.close} />}
          </div>
        </Popover>
      )}
    </div>
  );
}
