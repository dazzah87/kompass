// „Mein Tag“ fürs Kind: große Bildkarten zum Abhaken, nach Tageszeit; Sterne der Woche. Ganzer Bildschirm, für Kinderhände.
import { useState } from 'react';
import { ListPlus, X } from 'lucide-react';
import { choreIcon, slotOf, SLOTS } from '../../../shared/kidday';
import type { Member, Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useEscape, useStars, useTodoMutations, useTodos } from '../../hooks';
import { KidRank } from './KidRank';
import { TemplatePicker } from './TemplatePicker';
import { cssVars, Face, overlay } from '../ui';

export function KidDay({ member, todos, onClose }: { member: Member; todos: Todo[]; onClose: () => void }) {
  const { toggle } = useTodoMutations();
  const { settings } = useApp();
  const all = useTodos().data ?? [];
  const [tpl, setTpl] = useState(false);
  useEscape(onClose); // Vorlagen-Fenster liegt darueber und faengt Escape zuerst ab
  const count = useStars().data?.[member.id];
  const stars = count?.week ?? 0;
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
      {settings.todos.ranks && <KidRank memberId={member.id} total={count?.total} seen={count?.seen ?? -1} />}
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
        {settings.todos.templates && (
          <button className="btn ghost kid-more" onClick={() => setTpl(true)}><ListPlus size={22} /> Aufgabe dazunehmen</button>
        )}
      </div>
      {tpl && <TemplatePicker member={member} kid todos={all.filter((t) => t.list === 'chores')} onClose={() => setTpl(false)} />}
    </div>,
  );
}
