// Leisten-Knopf „Mein Tag“ (nur am Wand-iPad): ein Kind ⇒ direkt öffnen; mehrere ⇒ Gesichter zum Antippen („Wer bist du?“).
import { Sparkles } from 'lucide-react';
import { kidDayOn } from '../../../shared/features';
import { kidsAmong } from '../../../shared/timetable';
import { useApp } from '../../ctx';
import { usePopoverAnchor } from '../../hooks';
import { dayKey } from '../../lib/date';
import { cssVars, Face } from '../ui';
import { Popover } from '../overlays';
import { NavFace } from '../NavFace';

export function KidDayButton() {
  const { me, members, settings, openKidDay, prefs } = useApp();
  const iconsOnly = prefs.nav === 'compact';
  const pick = usePopoverAnchor();
  const today = dayKey(new Date());
  const kids = kidsAmong(members, today);
  if (me.role !== 'display' || !kidDayOn(settings) || kids.length === 0) return null;
  const only = kids.length === 1 ? kids[0] : undefined;
  const choose = (id: string) => {
    pick.close();
    openKidDay(id);
  };
  return (
    <>
      <button
        className="nav-btn"
        onPointerDown={pick.onPointerDown}
        onClick={(e) => (only ? openKidDay(only.id) : pick.toggle(e))}
        title={iconsOnly ? 'Mein Tag' : undefined}
        aria-expanded={only ? undefined : !!pick.anchor}
      >
        <NavFace icon={Sparkles} label="Mein Tag" />
      </button>
      {pick.anchor && (
        <Popover anchor={pick.anchor} onClose={pick.close}>
          <div className="kid-pick" role="group" aria-label="Wer bist du?">
            {kids.map((k) => (
              <button key={k.id} className="kid-pick-btn press" onClick={() => choose(k.id)}>
                <span className="face" style={cssVars({ '--c': k.color })}>
                  <Face member={k} />
                </span>
                <span>{k.name}</span>
              </button>
            ))}
          </div>
        </Popover>
      )}
    </>
  );
}
