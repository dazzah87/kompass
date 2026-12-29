import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TodoList } from '../../../shared/types';
import { api } from '../../api';
import { matches, useApp } from '../../ctx';
import { useMedia, useTodos } from '../../hooks';
import { todoPeople } from '../../../shared/todos';
import { CookidooBadge } from '../../addons/cookidoo/CookidooBadge';
import { GlideList } from '../GlideList';
import { InlineAdd } from './InlineAdd';
import { TodoRow, sortTodos } from './TodoRow';

/** Listen: To-Do; Einkauf nur mit eingeschalteter Einkaufsliste – am iPhone (untereinander) Einkauf zuerst: im Laden ohne Scrollen */
export function ListsView() {
  const { members, filter, settings, canCreate } = useApp();
  const todos = useTodos();
  const qc = useQueryClient();
  const stacked = useMedia('(max-width: 760px)');
  const clear = useMutation({ mutationFn: api.clearDone, onSettled: () => qc.invalidateQueries({ queryKey: ['todos'] }) });
  const panels: { list: TodoList; title: string; placeholder: string; empty: string }[] = [
    { list: 'todo', title: 'To-Do', placeholder: 'Neues To-Do …', empty: 'Nichts zu erledigen' },
    { list: 'shopping', title: 'Einkauf', placeholder: 'Was fehlt?', empty: 'Nichts einzukaufen' },
  ].filter((p) => p.list !== 'shopping' || settings.features.shopping) as {
    list: TodoList;
    title: string;
    placeholder: string;
    empty: string;
  }[];
  if (stacked) panels.reverse();
  return (
    <div className="board">
      {panels.map(({ list, title, placeholder, empty }) => {
        const mine = (todos.data ?? []).filter((t) => t.list === list && matches(filter, todoPeople(t))).sort(sortTodos);
        const done = mine.filter((t) => t.done).length;
        return (
          <section className="card" key={list} data-focus={`list-${list}`}>
            <div className="card-head">
              <div className="grow">
                <h2>{title}</h2>
                <div className="sub">
                  {mine.length - done} offen{list === 'shopping' && <CookidooBadge />}
                </div>
              </div>
              {done > 0 && (
                <button className="btn ghost sm" onClick={() => clear.mutate({ list, ids: mine.filter((t) => t.done).map((t) => t.id) })}>
                  Erledigte entfernen
                </button>
              )}
            </div>
            <GlideList className="scroll" ids={mine.map((t) => t.id)} scope={filter.join()}>
              {mine.length === 0 && (
                <div className="empty">{todos.isPending ? 'Lade …' : filter.length ? 'Für diese Auswahl steht hier nichts' : empty}</div>
              )}
              {mine.map((t) => (
                <TodoRow key={t.id} t={t} members={members} showMember={list === 'todo'} />
              ))}
            </GlideList>
            {canCreate && <InlineAdd list={list} memberId={null} placeholder={placeholder} title={title} />}
          </section>
        );
      })}
    </div>
  );
}
