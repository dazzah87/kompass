// Ein Termin im Zeitraster: antippen = öffnen, lange halten + ziehen = verschieben, am unteren Rand = Dauer ändern.
// Uhrzeit immer zuerst (fett): sonst schneidet ein zweizeiliger Titel sie bei einstündigen Terminen ab.
// Läuft gerade: voll in Personenfarbe und leicht angehoben (übrige Termine nur getönt).
// Überschneidung: Messing-Rahmen + ⚠ vor der Uhrzeit (ClashMark); die Erklärung steht im geöffneten Termin (ClashNote).
import { Repeat } from 'lucide-react';
import type { CalendarEvent, Member } from '../../../shared/types';
import { eventColor, eventVars, FAMILY_COLOR, fmt, segmentLabel } from '../../lib/date';
import { blockMode, type Placed } from '../../lib/layout';
import { cssVars } from '../ui';
import { ClashMark } from './ClashMark';
import { Badges } from './Badges';
import { BizMark } from './BizMark';
import { RideMark } from './RideMark';
import { useEventDrag } from './useEventDrag';

/** Rand oben/unten (2 × 4 px) + Uhrzeitzeile (12 px × 1,22 + 1 px) bzw. Titelzeile (14 px × 1,22) im „tall“-Termin */
const TITLE_TOP = 8 + 12 * 1.22 + 1;
const TITLE_LINE = 14 * 1.22;

export function TimeBlock({
  p,
  day,
  members,
  hourPx,
  col,
  cols,
  past,
  running,
  clash,
  away,
  draggable,
  onOpen,
  onDrop,
}: {
  p: Placed;
  day: { start: number; end: number };
  members: Member[];
  hourPx: number;
  col: number;
  cols: number;
  past: boolean;
  running: boolean;
  clash: boolean;
  /** Namen der anderen Eltern, die zur selben Zeit dienstlich weg sind (nur am dienstlichen Termin) */ away?: string;
  draggable: boolean;
  onOpen: (e: CalendarEvent) => void;
  onDrop: (e: CalendarEvent, start: Date, end: Date) => void;
}) {
  const start = new Date(p.e.start);
  const end = new Date(p.e.end);
  const { handlers, drag, preview, dayDelta } = useEventDrag({
    enabled: draggable,
    start,
    end,
    hourPx,
    col,
    cols,
    onDrop: (s, e) => onDrop(p.e, s, e),
  });
  const mode = blockMode(p.height);
  const color = eventColor(members, p.e);
  const short = mode === 'short';
  const shown = preview ?? { start, end };
  const dy = preview ? ((+preview.start - +start) / 3600_000) * hourPx - dayDelta * 24 * hourPx : 0;
  const dh = preview && drag?.mode === 'resize' ? ((+preview.end - +end) / 3600_000) * hourPx : 0;
  // Titelzeilen unter der Uhrzeit, die ganz passen – der Rest endet mit „…“ statt halb abgeschnitten (Maße: calendar.css)
  const lines = Math.max(1, Math.floor((p.height - 2 + dh - TITLE_TOP) / TITLE_LINE));
  // kurz (einzeilig): nur Beginn; ueber Mitternacht: „ab 15:00“ / „bis 13:00“ statt „15:00 – 13:00“
  const time = drag ? `${fmt(shown.start, 'HH:mm')} – ${fmt(shown.end, 'HH:mm')}` : segmentLabel(p.e, day.start, day.end, short);
  // schmale Spalte: „11:00“ / „– 15:00“ statt Strich am Zeilenende
  const [from, to] = time.split(' – ');
  const when = to ? (
    <>
      {from} <span className="bm-end">– {to}</span>
    </>
  ) : (
    time
  );
  const rep = (
    <>
      {p.e.local && p.e.local.repeat !== 'none' && <Repeat size={12} className="rep" aria-label="Serie" />}
      <RideMark e={p.e} members={members} />
    </>
  );
  return (
    <button
      {...handlers}
      className={`blk u-stripe press ${mode === 'snug' ? 'tall snug' : mode}${lines === 1 ? ' one' : ''}${past ? ' past' : ''}${running ? ' running' : ''}${color === FAMILY_COLOR ? ' fam' : ''}${clash ? ' clash' : ''}${p.over ? ' over' : ''}${draggable ? ' can-drag' : ''}${drag ? ' dragging' : ''}`}
      aria-current={running ? 'time' : undefined}
      style={{
        ...cssVars({
          ...eventVars(members, p.e),
          '--top': `${p.top}px`,
          '--h': `${p.height - 2 + dh}px`,
          '--lines': lines,
          '--l': p.left,
          '--w': p.width,
        }),
        ...(drag ? { transform: `translate(${dayDelta * drag.colW}px, ${drag.mode === 'move' ? dy : 0}px)` } : {}),
      }}
      onClick={(ev) => {
        ev.stopPropagation();
        onOpen(p.e);
      }}
    >
      {clash && <ClashMark />}
      {short ? (
        <>
          <span className="bt">
            <BizMark e={p.e} size={12} />
            {p.e.title}
          </span>
          <span className="bm">
            {when}
            {rep}
          </span>
        </>
      ) : (
        <span className="tx">
          {/* echtes Leerzeichen: ohne es ist „16:00Adventsmarktbesuch“ ein einziges Wort, das Safari 16 nicht umbricht, sondern abschneidet */}
          <span className="bm">
            {when}
            {rep}
          </span>{' '}
          <span className="bt">
            <BizMark e={p.e} size={12} />
            {p.e.title}
          </span>
          {/* „snug“: neben Uhrzeit und Titel bliebe von den Gesichtern nur ein Rand; die Farbe sagt, wer dran ist */}
          {!drag && mode !== 'snug' && <Badges e={p.e} members={members} inline />}
          {away && mode !== 'snug' && <span className="away-chip">{away} auch weg</span>}
        </span>
      )}
    </button>
  );
}
