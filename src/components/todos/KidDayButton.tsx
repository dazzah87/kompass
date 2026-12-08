// Leisten-Knopf „Mein Tag“ (nur am Wand-iPad): ein Kind ⇒ direkt öffnen; mehrere ⇒ Gesichter zum Antippen („Wer bist du?“).
import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { canHaveTimetable } from '../../../shared/timetable';
import { useApp } from '../../ctx';
import { dayKey } from '../../lib/date';
import { cssVars, Face } from '../ui';
import { Popover } from '../overlays';

export function KidDayButton() {
  const { me, members, settings, openKidDay } = useApp();
  const [pick, setPick] = useState<HTMLElement | null>(null);
  const today = dayKey(new Date());
  const kids = members.filter((m) => canHaveTimetable(m, today));
  if (me.role !== 'display' || !settings.todos.kidDay || kids.length === 0) return null;
  const only = kids.length === 1 ? kids[0] : undefined;
  const choose = (id: string) => { setPick(null); openKidDay(id); };
  return (
    <>
      <button className="nav-btn" onClick={(e) => (only ? openKidDay(only.id) : setPick(e.currentTarget))} aria-expanded={only ? undefined : !!pick}>
        <Sparkles size={26} strokeWidth={1.9} />
        <span className="nav-label">Mein Tag</span>
      </button>
      {pick && (
        <Popover anchor={pick} onClose={() => setPick(null)}>
          <div className="kid-pick" role="group" aria-label="Wer bist du?">
            {kids.map((k) => (
              <button key={k.id} className="kid-pick-btn press" onClick={() => choose(k.id)}>
                <span className="face" style={cssVars({ '--c': k.color })}><Face member={k} /></span>
                <span>{k.name}</span>
              </button>
            ))}
          </div>
        </Popover>
      )}
    </>
  );
}
