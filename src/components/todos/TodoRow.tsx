import { useId, useState } from 'react';
import { Bell, Check, Clock, Repeat, Trash2 } from 'lucide-react';
import { routineOf } from '../../../shared/routines';
import { useSwipeRow } from './useSwipeRow';
import { remindLabel } from '../../../shared/todoReminders';
import { TODO_REPEAT_LABEL, todoPeople } from '../../../shared/todos';
import type { Member, Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTodoMutations } from '../../hooks';
import { useUndo } from '../../useUndo';
import { colorOf, memberOf } from '../../lib/date';
import { Avatar, cssVars } from '../ui';
import { TodoModal } from '../lazy';

export const sortTodos = (a: Todo, b: Todo) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt);

/** Löschen mit „Rückgängig“: erst nach 6 s wirklich löschen – Rückgängig behält Erledigt-Status und Reihenfolge */
function useTodoDelete(t: Todo) {
  const { toggle, remove, add } = useTodoMutations();
  const undo = useUndo();
  return () =>
    undo.later(
      `todo:${t.id}`,
      `„${t.title}“ gelöscht`,
      () => remove.mutateAsync(t.id),
      // schon endgueltig geloescht (App kurz verlassen): neu anlegen, Erledigt-Status uebernehmen
      () =>
        add
          .mutateAsync({
            title: t.title,
            list: t.list,
            memberId: t.memberId,
            ...(t.alsoIds?.length ? { memberIds: todoPeople(t) } : {}),
            repeat: t.repeat,
            remind: t.remind,
            routine: t.routine ?? null,
            ...(t.noStar ? { noStar: true } : {}),
          })
          .then((n) => {
            if (t.done) toggle.mutate({ id: n.id, done: true });
          }),
    );
}

/** Ein Eintrag: grosser Haken zum Abhaken; Eltern wischen nach links zum Löschen (rückgängig machbar) oder tippen
 *  auf den Text zum Bearbeiten (dort auch „Löschen“). Am Wand-Display (Kinder) nur abhaken. */
/** `later`: Routine gerade nicht dran (nur sichtbar, wenn die Routine oben gewählt ist) – blass mit „ab 18:00“ */
export function TodoRow({
  t,
  members,
  showMember = true,
  later = false,
}: {
  t: Todo;
  members: Member[];
  showMember?: boolean;
  later?: boolean;
}) {
  const { toggle } = useTodoMutations();
  const { canManage, settings } = useApp();
  const routine = routineOf(t, settings.todos.routines);
  const [edit, setEdit] = useState(false);
  const metaId = useId();
  const del = useTodoDelete(t);
  const swipe = useSwipeRow(canManage, del);
  const who = todoPeople(t)
    .map((id) => memberOf(members, id))
    .filter((x): x is Member => !!x);
  const meta = (showMember && who.length > 0) || t.repeat !== 'none' || !!t.remind || !!routine || !!t.noStar;
  return (
    <div className={`item-wrap${swipe.armed ? ' armed' : ''}`} data-glide={t.id}>
      {swipe.offset < 0 && (
        <span className="item-del" aria-hidden>
          <Trash2 size={20} /> Löschen
        </span>
      )}
      <div
        className={`item${t.done ? ' done' : ''}${later ? ' later' : ''}${swipe.offset < 0 ? ' swiping' : ''}`}
        {...swipe.handlers}
        style={{
          ...cssVars({ '--c': colorOf(members, who.length > 1 ? null : t.memberId) }),
          /* mehrere Personen: Familienfarbe statt nur der ersten */ ...(swipe.offset
            ? { transform: `translateX(${swipe.offset}px)` }
            : {}),
        }}
      >
        {/* Routine noch nicht dran: nicht abhakbar – sonst öffnet sie zu ihrer Uhrzeit wieder und der Stern ist schon vergeben */}
        <button
          className="check press"
          onClick={() => toggle.mutate({ id: t.id, done: !t.done })}
          disabled={later}
          aria-label={later ? `Erst ${routine?.from ? `ab ${routine.from}` : 'später'}` : `„${t.title}“ erledigt`}
          aria-pressed={t.done}
        >
          {t.done && <Check size={24} strokeWidth={3.5} />}
        </button>
        {/* Eltern: auf den Text tippen = bearbeiten (Titel, Person, Wiederholen, Erinnern, Löschen) */}
        <div
          className={`txt${canManage ? ' editable' : ''}`}
          onClick={
            canManage
              ? () => {
                  if (!swipe.swiped.current) setEdit(true);
                }
              : undefined
          }
          role={canManage ? 'button' : undefined}
          tabIndex={canManage ? 0 : undefined}
          aria-label={canManage ? `„${t.title}“ bearbeiten` : undefined}
          // „Wöchentlich“, Person, Erinnerung: mit eigenem Namen läse VoiceOver sie sonst nicht vor
          aria-describedby={canManage && meta ? metaId : undefined}
          onKeyDown={
            canManage
              ? (e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault(); // Leertaste scrollt sonst die Liste
                  setEdit(true);
                }
              : undefined
          }
        >
          {t.title}
          {meta && (
            <div className="meta" id={metaId}>
              {showMember && who.length > 0 && (
                <span className="who">
                  {who.map((m) => (
                    <Avatar key={m.id} member={m} size={18} />
                  ))}{' '}
                  {who.map((m) => m.name).join(', ')}
                </span>
              )}
              {t.repeat !== 'none' && (
                <span>
                  <Repeat size={14} className="u-ic-inline" /> {TODO_REPEAT_LABEL[t.repeat]}
                </span>
              )}
              {routine && (
                <span>
                  <Clock size={14} className="u-ic-inline" /> {later && routine.from ? `ab ${routine.from}` : routine.name}
                </span>
              )}
              {t.remind && (
                <span>
                  <Bell size={14} className="u-ic-inline" /> {remindLabel(t)}
                </span>
              )}
              {t.noStar && <span>Ohne Stern</span>}
            </div>
          )}
        </div>
      </div>
      {edit && <TodoModal list={t.list} todo={t} onClose={() => setEdit(false)} onDelete={del} />}
    </div>
  );
}
