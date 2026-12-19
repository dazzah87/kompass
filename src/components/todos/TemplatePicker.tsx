// Vorlagen: übliche Aufgaben mit einem Tipp auf die Tafel einer Person (auch aus „Mein Tag“).
import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { hasTemplate, templateGroups } from '../../../shared/choreTemplates';
import { choreIcon } from '../../../shared/kidday';
import { TODO_REPEATS, TODO_REPEAT_LABEL } from '../../../shared/todos';
import type { Routine } from '../../../shared/routines';
import type { Member, Todo } from '../../../shared/types';
import { useTodoMutations } from '../../hooks';
import { cssVars, FieldGroup, Modal } from '../ui';

/** `routine` = oben gewählte Routine: neue Aufgaben landen darin (sonst ohne Routine, z. B. aus „Mein Tag“) */
export function TemplatePicker({
  member,
  kid,
  todos,
  routine,
  onClose,
}: {
  member: Member | null;
  kid: boolean;
  todos: Todo[];
  routine?: Routine;
  onClose: () => void;
}) {
  const { add } = useTodoMutations();
  const memberId = member?.id ?? null;
  // sofort als „schon da“ zeigen – sonst legt schnelles Doppeltippen (Kinder!) die Aufgabe zweimal an
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  // Wiederholung wählt die Person selbst – gilt für jede Vorlage, die sie danach antippt
  const [repeat, setRepeat] = useState<Todo['repeat']>('daily');
  const send = (title: string) => {
    setSent((s) => new Set(s).add(title));
    add.mutate(
      { title, list: 'chores', memberId, repeat, routine: routine?.id ?? null },
      {
        onError: () =>
          setSent((s) => {
            const n = new Set(s);
            n.delete(title);
            return n;
          }),
      },
    );
  };
  return (
    <Modal
      title={`Vorlagen für ${member?.name ?? 'alle'}${routine ? ` · ${routine.name}` : ''}`}
      onClose={onClose}
      color={member?.color}
      wide
    >
      <FieldGroup label="Wiederholen">
        <div className="row">
          {TODO_REPEATS.map((r) => (
            <button
              type="button"
              key={r}
              className={`btn sm ${repeat === r ? '' : 'ghost'}`}
              aria-pressed={repeat === r}
              onClick={() => setRepeat(r)}
            >
              {TODO_REPEAT_LABEL[r]}
            </button>
          ))}
        </div>
      </FieldGroup>
      <div className="tpl" style={cssVars({ '--c': member?.color })}>
        {templateGroups(kid).map((g) => (
          <section key={g.title}>
            <h4>{g.title}</h4>
            <div className="tpl-grid">
              {g.items.map((t) => {
                const has = sent.has(t.title) || hasTemplate(todos, memberId, t.title, routine?.id);
                const { icon } = choreIcon(t.title);
                return (
                  <button
                    key={t.title}
                    type="button"
                    className={`tpl-item press${has ? ' has' : ''}`}
                    disabled={has}
                    aria-label={`${t.title}${has ? ' (schon da)' : ' hinzufügen'}`}
                    onClick={() => {
                      if (!has) send(t.title);
                    }}
                  >
                    <span className="pic" aria-hidden>
                      {icon}
                    </span>
                    <span className="grow">
                      <b>{t.title}</b>
                    </span>
                    {has ? <Check size={20} aria-hidden /> : <Plus size={20} aria-hidden />}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Modal>
  );
}
