import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CircleCheckBig, ClipboardList, ShoppingBasket, X, Search } from 'lucide-react';
import { parseISO } from 'date-fns';
import type { CalendarEvent, Todo } from '../../shared/types';
import { api } from '../api';
import { createPortal } from 'react-dom';
import { useDialog } from '../hooks/dialog';
import { useApp } from '../ctx';
import { eventPeople, eventVars, fmt, multiDay, timeRange } from '../lib/date';
import { cssVars } from './ui';
import { listOn } from '../../shared/features';

const LIST_ICON = { chores: CircleCheckBig, todo: ClipboardList, shopping: ShoppingBasket } as const;

/** Was sich durchsuchen lässt – Termine, Aufgaben und Listen nur, wenn sie an sind (Einstellungen → Funktionen) */
function searchable(calendar: boolean, chores: boolean, lists: boolean) {
  const parts = [...(calendar ? ['Termine'] : []), ...(chores ? ['Aufgaben'] : []), ...(lists ? ['Listen'] : [])];
  const last = parts.pop();
  return {
    what: last ? `${parts.length ? `${parts.join(', ')} und ` : ''}${last} · ` : '',
    todoHead: chores && lists ? 'Aufgaben & Listen' : chores ? 'Aufgaben' : 'Listen',
  };
}

/** Suche ueber Termine (ein halbes Jahr zurueck, ein Jahr voraus), Aufgaben und Listen */
export function SearchOverlay({ onClose }: { onClose: () => void }) {
  const { members, go, setCal, openEvent, settings } = useApp();
  const ref = useDialog(onClose);
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 250);
    return () => clearTimeout(t);
  }, [input]);
  const res = useQuery({ queryKey: ['search', q], queryFn: () => api.search(q), enabled: q.length >= 2, staleTime: 10_000 });

  const showEvent = (e: CalendarEvent) => {
    onClose();
    go('calendar');
    setCal({ anchor: parseISO(e.start) });
    openEvent(e);
  };
  const showTodo = (t: Todo) => {
    onClose();
    go(t.list === 'chores' ? 'chores' : 'lists');
  };
  const d = res.data;
  const todos = (d?.todos ?? []).filter((t) => listOn(settings, t.list));
  const events = settings.features.calendar ? (d?.events ?? []) : []; // Kalender aus: keine Termine
  const empty = d && events.length + todos.length === 0;
  const { what, todoHead } = searchable(settings.features.calendar, settings.features.chores, settings.features.lists);

  return createPortal(
    <dialog
      ref={ref}
      className="modal-bg"
      aria-label="Suche"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal search-modal">
        <div className="search-box">
          <Search size={24} color="var(--muted)" />
          <input
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Suchen …"
            enterKeyHint="search"
            aria-label="Suchbegriff"
          />
          <button className="btn ghost icon close-btn" onClick={onClose} aria-label="Schließen">
            <X size={20} />
          </button>
        </div>
        <div className="results">
          {q.length < 2 && <p className="hint u-center">{what}ab 2 Buchstaben</p>}
          {res.isFetching && !d && <p className="hint u-center">Suche …</p>}
          {empty && <p className="hint u-center">Nichts gefunden für „{q}“</p>}
          {res.isError && q.length >= 2 && (
            <p className="note err" role="alert">
              Suche klappt gerade nicht – Kompass-Rechner nicht erreichbar?
            </p>
          )}
          {!!events.length && <div className="sep">Termine</div>}
          {events.map((e) => (
            <button key={e.id} className="res" onClick={() => showEvent(e)}>
              <span className="dot" style={cssVars(eventVars(members, e))} />
              <div className="grow">
                <b>{e.title}</b>
                <span className="hint">
                  {multiDay(e) ? timeRange(e) : `${fmt(parseISO(e.start), 'EEE, d. MMM yyyy')} · ${timeRange(e)}`}
                  {e.location ? ` · ${e.location}` : ''}
                  {` · ${
                    eventPeople(members, e)
                      .map((m) => m.name)
                      .join(', ') || 'Alle'
                  }`}
                </span>
              </div>
            </button>
          ))}
          {!!todos.length && <div className="sep">{todoHead}</div>}
          {todos.map((t) => {
            const Icon = LIST_ICON[t.list];
            return (
              <button key={t.id} className="res" onClick={() => showTodo(t)}>
                <Icon size={24} color="var(--muted)" />
                <div className="grow">
                  <b style={t.done ? { textDecoration: 'line-through' } : undefined}>{t.title}</b>
                  <span className="hint">
                    {{ chores: 'Aufgabe', todo: 'To-Do', shopping: 'Einkauf' }[t.list]}
                    {t.done ? ' · erledigt' : ''}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
