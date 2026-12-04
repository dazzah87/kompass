// Vorlagen: übliche Aufgaben mit einem Tipp auf die Tafel einer Person (auch aus „Mein Tag“).
import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { hasTemplate, templateGroups } from '../../../shared/choreTemplates';
import { choreIcon } from '../../../shared/kidday';
import { TODO_REPEAT_LABEL } from '../../../shared/todos';
import type { Member, Todo } from '../../../shared/types';
import { useTodoMutations } from '../../hooks';
import { Modal } from '../ui';

export function TemplatePicker({ member, kid, todos, onClose }: { member: Member | null; kid: boolean; todos: Todo[]; onClose: () => void }) {
  const { add } = useTodoMutations();
  const memberId = member?.id ?? null;
  // sofort als „schon da“ zeigen – sonst legt schnelles Doppeltippen (Kinder!) die Aufgabe zweimal an
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  const send = (title: string, repeat: Todo['repeat']) => {
    setSent((s) => new Set(s).add(title));
    add.mutate({ title, list: 'chores', memberId, repeat }, { onError: () => setSent((s) => { const n = new Set(s); n.delete(title); return n; }) });
  };
  return (
    <Modal title={`Vorlagen für ${member?.name ?? 'alle'}`} onClose={onClose} color={member?.color}>
      <div className="tpl">
        {templateGroups(kid).map((g) => (
          <section key={g.title}>
            <h4>{g.title}</h4>
            <div className="tpl-grid">
              {g.items.map((t) => {
                const has = sent.has(t.title) || hasTemplate(todos, memberId, t.title);
                const { icon } = choreIcon(t.title);
                return (
                  <button key={t.title} type="button" className={`tpl-item press${has ? ' has' : ''}`} disabled={has} aria-label={`${t.title}${has ? ' (schon da)' : ' hinzufügen'}`}
                    onClick={() => { if (!has) send(t.title, t.repeat); }}>
                    <span className="pic" aria-hidden>{icon}</span>
                    <span className="grow"><b>{t.title}</b><small>{TODO_REPEAT_LABEL[t.repeat]}</small></span>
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
