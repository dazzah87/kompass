import { useState } from 'react';
import type { CalendarEvent, Member } from '../../../shared/types';
import { eventColor, fmt } from '../../lib/date';
import type { Crowd } from '../../lib/crowd';
import { cssVars } from '../ui';
import { Popover } from '../overlays';

const hm = (ms: number) => fmt(new Date(ms), 'HH:mm');

/** Sammelkarte „3 Termine“ statt schmaler Streifen; antippen ⇒ Liste, daraus einen Termin öffnen */
export function CrowdBlock({ c, members, onOpen }: { c: Crowd; members: Member[]; onOpen: (e: CalendarEvent) => void }) {
  const [open, setOpen] = useState<HTMLElement | null>(null);
  const first = c.items[0]!;
  return (
    <>
      <button className="blk crowd press" aria-label={`${c.items.length} Termine gleichzeitig`}
        style={cssVars({ '--c': eventColor(members, first.e), '--top': `${c.top}px`, '--h': `${c.height - 2}px`, '--l': c.left, '--w': c.width })}
        onClick={(ev) => { ev.stopPropagation(); setOpen(ev.currentTarget); }}>
        <span className="bt">{c.items.length} Termine</span>
        <span className="crowd-dots" aria-hidden>{c.items.map((p) => <i key={p.e.id} style={cssVars({ '--c': eventColor(members, p.e) })} />)}</span>
        <span className="bm">{c.items.map((p) => p.e.title).join(' · ')}</span>
      </button>
      {/* Popover hängt im Body, Klicks steigen aber im React-Baum zur Tagesspalte auf (dort: „neuer Termin“) */}
      {open && (
        <span onClick={(ev) => ev.stopPropagation()}>
        <Popover anchor={open} onClose={() => setOpen(null)}>
          {c.items.map((p) => (
            <button key={p.e.id} className="menu-item crowd-item" style={cssVars({ '--c': eventColor(members, p.e) })} onClick={() => { setOpen(null); onOpen(p.e); }}>
              <span className="tm">{hm(p.startMs)}–{hm(p.endMs)}</span> {p.e.title}
            </button>
          ))}
        </Popover>
        </span>
      )}
    </>
  );
}
