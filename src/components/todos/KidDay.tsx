// „Mein Tag“ fürs Kind: große Bildkarten zum Abhaken, nach Tageszeit; Sterne der Woche. Ganzer Bildschirm, für Kinderhände.
import { useState } from 'react';
import { X } from 'lucide-react';
import { choreIcon, slotOf, SLOTS } from '../../../shared/kidday';
import type { Member, Todo } from '../../../shared/types';
import { useEscape, useStars, useTodoMutations } from '../../hooks';
import { cssVars, Face, overlay } from '../ui';

export function KidDay({ member, todos, onClose }: { member: Member; todos: Todo[]; onClose: () => void }) {
  const { toggle } = useTodoMutations();
  useEscape(onClose);
  const stars = useStars().data?.[member.id] ?? 0;
  const [burst, setBurst] = useState<string | null>(null);
  const open = todos.filter((t) => !t.done).length;
  const tap = (t: Todo) => {
    if (!t.done) { setBurst(t.id); window.setTimeout(() => setBurst(null), 900); }
    toggle.mutate({ id: t.id, done: !t.done });
  };
  return overlay(
    <div className="kidday" style={cssVars({ '--c': member.color })} role="dialog" aria-label={`Mein Tag – ${member.name}`}>
      <header className="kid-head">
        <span className="kid-face"><Face member={member} /></span>
        <div className="grow">
          <h2>Mein Tag</h2>
          <div className="sub">{todos.length === 0 ? 'Heute nichts zu tun' : open === 0 ? 'Alles geschafft! 🎉' : `Noch ${open} von ${todos.length}`}</div>
        </div>
        <div className="kid-stars" aria-label={`${stars} Sterne diese Woche`}>⭐ {stars}<small>diese Woche</small></div>
        <button className="btn ghost icon" onClick={onClose} aria-label="Schließen"><X size={26} /></button>
      </header>
      <div className="kid-body">
        {SLOTS.map((slot) => {
          const list = todos.filter((t) => slotOf(t) === slot);
          if (!list.length) return null;
          return (
            <section key={slot}>
              {slot !== 'Heute' || list.length !== todos.length ? <h3>{slot}</h3> : null}
              <div className="kid-cards">
                {list.map((t) => {
                  const { icon, text } = choreIcon(t.title);
                  return (
                    <button key={t.id} className={`kid-card press${t.done ? ' done' : ''}`} aria-pressed={t.done} onClick={() => tap(t)}>
                      <span className="pic" aria-hidden>{icon}</span>
                      <span className="label">{text}</span>
                      {t.remind && <span className="when">{t.remind.time}</span>}
                      {burst === t.id && <span className="burst" aria-hidden>⭐</span>}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>,
  );
}
