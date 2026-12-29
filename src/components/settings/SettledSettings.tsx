// „Sitzt schon?“ (Eltern): Aufgaben, die ein Kind acht Wochen lang fast immer geschafft hat – ohne Stern weiter oder weiter üben.
import { settledText } from '../../../shared/settled';
import { kidDayRules } from '../../../shared/kidView';
import { useApp } from '../../ctx';
import { useSettled, useTodoMutations, useTodos } from '../../hooks';
import { useUndo } from '../../useUndo';
import { Card, SetRow } from './common';

export function SettledSettings() {
  const { members, settings } = useApp();
  const { update } = useTodoMutations();
  const undo = useUndo();
  const todos = useTodos().data ?? [];
  const key = (id: string) => `settled:${id}`;
  const list = (useSettled().data ?? []).flatMap((s) => {
    const todo = todos.find((t) => t.id === s.todoId);
    const kid = members.find((m) => m.id === s.memberId);
    return todo && kid && !undo.hidden(key(s.todoId)) ? [{ s, todo, kid }] : [];
  });
  if (!list.length) return null;
  const answer = (id: string, text: string, p: { noStar?: boolean; practise?: boolean }) =>
    undo.later(
      key(id),
      text,
      () => update.mutateAsync({ id, p }),
      // schon gespeichert (App kurz verlassen): Stern und Vorschlag zurückholen
      () => update.mutate({ id, p: { ...(p.noStar ? { noStar: false } : {}), practise: false } }),
    );
  const goals = list.some((x) => kidDayRules(settings.todos, x.kid.id).goal);
  return (
    <Card
      title="Sitzt schon?"
      hint="Diese Aufgaben klappen seit acht Wochen fast immer."
      info={`Ohne Stern bleiben sie in „Mein Tag“, und das Kind macht sie aus Gewohnheit.${
        goals ? ' Sie zählen dann nicht mehr zum Wochenziel, passt es danach an.' : ''
      }`}
    >
      {list.map(({ s, todo, kid }) => (
        <SetRow key={todo.id} title={`${kid.name}: ${todo.title}`} hint={settledText(s, todo.repeat)}>
          <div className="u-flex u-gap-5">
            <button
              type="button"
              className="btn ghost sm"
              aria-label={`„${todo.title}“ weiter üben`}
              onClick={() => answer(todo.id, `„${todo.title}“ gibt weiter Sterne`, { practise: true })}
            >
              Weiter üben
            </button>
            <button
              type="button"
              className="btn sm"
              aria-label={`„${todo.title}“ ohne Stern weiterführen`}
              onClick={() => answer(todo.id, `„${todo.title}“ läuft ohne Stern weiter`, { noStar: true })}
            >
              Ohne Stern
            </button>
          </div>
        </SetRow>
      ))}
    </Card>
  );
}
