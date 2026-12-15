// iPhone: Kalender-Steuerung in einer Zeile. Der Zeitraum ist selbst der Knopf für die Ansicht (Tag, Woche, 2 Wochen,
// Monat); im Entwurf „eine Zeile“ steht dort auch „Heute“, und die Personen öffnen sich hinter einem Knopf.
import { ChevronDown, ChevronLeft, ChevronRight, Users } from 'lucide-react';
import type { CalView } from '../../../shared/types';
import { useApp } from '../../ctx';
import { usePopoverAnchor } from '../../hooks';
import { VIEW_LABEL, compactLabel, headerLabel, periodStart, shiftPeriod } from '../../lib/date';
import { schoolToday } from '../../lib/schoolWeek';
import { Popover } from '../overlays';
import { FamilyBar } from './FamilyBar';

const VIEWS: CalView[] = ['day', 'week', '2week', 'month'];

export function CompactControls({ oneRow }: { oneRow: boolean }) {
  const { cal, setCal, filter } = useApp();
  const menu = usePopoverAnchor();
  const people = usePopoverAnchor();
  const atToday =
    +periodStart(cal.mode, cal.anchor, cal.from) === +periodStart(cal.mode, cal.school ? schoolToday(new Date()) : new Date(), cal.from);
  // Sichtbar: KW (passt neben die Knöpfe); vorgelesen: der volle Zeitraum
  const range = headerLabel(cal.mode, cal.anchor, true, false, cal.from);
  const shown = compactLabel(cal.mode, cal.anchor, cal.from);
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
        aria-label={hasMenu ? `Zeitraum ${range} – Ansicht wählen` : `Zeitraum ${range}`}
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
      {oneRow && (
        <button
          className={`ctl press people-btn${filter.length ? ' hl' : ''}`}
          onPointerDown={people.onPointerDown}
          onClick={people.toggle}
          aria-label={filter.length ? 'Personen – gefiltert' : 'Personen'}
          aria-expanded={!!people.anchor}
        >
          <Users size={20} />
        </button>
      )}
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
            {!cal.school &&
              VIEWS.map((m) => (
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
      {people.anchor && (
        <Popover anchor={people.anchor} onClose={people.close}>
          <FamilyBar />
        </Popover>
      )}
    </div>
  );
}
