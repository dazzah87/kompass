// Ein Termin im Zeitraster: antippen = öffnen, lange halten + ziehen = verschieben, am unteren Rand = Dauer ändern.
import { AlertTriangle, Repeat } from 'lucide-react';
import type { CalendarEvent, Member } from '../../../shared/types';
import { eventColor, fmt, segmentLabel } from '../../lib/date';
import type { Placed } from '../../lib/layout';
import { cssVars } from '../ui';
import { Badges } from './Badges';
import { useEventDrag } from './useEventDrag';

export function TimeBlock({ p, day, members, hourPx, col, cols, past, clash, draggable, onOpen, onDrop }: {
  p: Placed; day: { start: number; end: number }; members: Member[]; hourPx: number; col: number; cols: number; past: boolean; clash: boolean; draggable: boolean;
  onOpen: (e: CalendarEvent) => void; onDrop: (e: CalendarEvent, start: Date, end: Date) => void;
}) {
  const start = new Date(p.e.start);
  const end = new Date(p.e.end);
  const { handlers, drag, preview, dayDelta } = useEventDrag({ enabled: draggable, start, end, hourPx, col, cols, onDrop: (s, e) => onDrop(p.e, s, e) });
  const short = p.height < 44;
  const shown = preview ?? { start, end };
  const dy = preview ? ((+preview.start - +start) / 3600_000) * hourPx - dayDelta * 24 * hourPx : 0;
  const dh = preview && drag?.mode === 'resize' ? ((+preview.end - +end) / 3600_000) * hourPx : 0;
  return (
    <button {...handlers}
      className={`blk press${short ? ' short' : ''}${past ? ' past' : ''}${clash ? ' clash' : ''}${p.over ? ' over' : ''}${draggable ? ' can-drag' : ''}${drag ? ' dragging' : ''}`}
      style={{
        ...cssVars({ '--c': eventColor(members, p.e), '--top': `${p.top}px`, '--h': `${p.height - 2 + dh}px`, '--l': p.left, '--w': p.width }),
        ...(drag ? { transform: `translate(${dayDelta * drag.colW}px, ${drag.mode === 'move' ? dy : 0}px)` } : {}),
      }}
      onClick={(ev) => { ev.stopPropagation(); onOpen(p.e); }}>
      <span className="bt">{p.e.title}</span>
      <span className="bm">
        {clash && <AlertTriangle size={11} className="clash-ico" aria-label="Überschneidung – antippen für Details" />}
        {/* kurz: nur Beginn, vor dem Titel; ueber Mitternacht: „ab 15:00“ / „bis 13:00“ statt „15:00 – 13:00“ */}
        {drag ? `${fmt(shown.start, 'HH:mm')} – ${fmt(shown.end, 'HH:mm')}` : segmentLabel(p.e, day.start, day.end, short)}
        {p.e.local && p.e.local.repeat !== 'none' && <Repeat size={11} className="rep" aria-label="Serie" />}
        {!short && !drag && <Badges e={p.e} members={members} inline />}
      </span>
    </button>
  );
}
