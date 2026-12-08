import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CircleCheckBig, ClipboardList, ShoppingBasket, Utensils, X, Search } from 'lucide-react';
import { parseISO } from 'date-fns';
import type { CalendarEvent, Todo } from '../../shared/types';
import { api } from '../api';
import { createPortal } from 'react-dom';
import { useDialog } from '../hooks/dialog';
import { useApp } from '../ctx';
import { eventColor, fmt, multiDay, timeRange } from '../lib/date';
import { cssVars } from './ui';

const LIST_ICON = { chores: CircleCheckBig, todo: ClipboardList, shopping: ShoppingBasket } as const;

/** Suche ueber Termine (ein halbes Jahr zurueck, ein Jahr voraus), Aufgaben, Listen und Essensplan */
export function SearchOverlay({ onClose }: { onClose: () => void }) {
  const { members, go, setCal, openEvent, settings } = useApp();
  const ref = useDialog(onClose);
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(input.trim()), 250); return () => clearTimeout(t); }, [input]);
  const res = useQuery({ queryKey: ['search', q], queryFn: () => api.search(q), enabled: q.length >= 2, staleTime: 10_000 });

  const showEvent = (e: CalendarEvent) => { onClose(); go('calendar'); setCal({ anchor: parseISO(e.start) }); openEvent(e); };
  const showTodo = (t: Todo) => { onClose(); go(t.list === 'chores' ? 'chores' : 'lists'); };
  const d = res.data;
  const empty = d && d.events.length + d.todos.length + d.meals.length === 0;

  return createPortal(
    <dialog ref={ref} className="modal-bg" aria-label="Suche" onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" style={{ width: 'min(680px, 100%)' }}>
        <div className="search-box">
          <Search size={22} color="var(--muted)" />
          <input autoFocus value={input} onChange={(e) => setInput(e.target.value)} placeholder={settings.features.shopping ? 'Termine, Aufgaben, Einkauf suchen …' : 'Termine und Aufgaben suchen …'} enterKeyHint="search" aria-label="Suchbegriff" />
          <button className="btn ghost icon" style={{ width: 44, height: 44 }} onClick={onClose} aria-label="Schließen"><X size={20} /></button>
        </div>
        <div className="results">
          {q.length < 2 && <p className="hint" style={{ textAlign: 'center' }}>Mindestens 2 Buchstaben eingeben</p>}
          {res.isFetching && !d && <p className="hint" style={{ textAlign: 'center' }}>Suche …</p>}
          {empty && <p className="hint" style={{ textAlign: 'center' }}>Nichts gefunden für „{q}“</p>}
          {res.isError && q.length >= 2 && <p className="note err" role="alert">Suche klappt gerade nicht – Kompass-Rechner nicht erreichbar?</p>}
          {!!d?.events.length && <div className="sep">Termine</div>}
          {d?.events.map((e) => (
            <button key={e.id} className="res" onClick={() => showEvent(e)}>
              <span className="dot" style={cssVars({ '--c': eventColor(members, e) })} />
              <div className="grow"><b>{e.title}</b><span className="hint">{multiDay(e) ? timeRange(e) : `${fmt(parseISO(e.start), 'EEE, d. MMM yyyy')} · ${timeRange(e)}`}{e.location ? ` · ${e.location}` : ''}</span></div>
            </button>
          ))}
          {!!d?.todos.length && <div className="sep">Aufgaben & Listen</div>}
          {d?.todos.map((t) => {
            const Icon = LIST_ICON[t.list];
            return (
              <button key={t.id} className="res" onClick={() => showTodo(t)}>
                <Icon size={22} color="var(--muted)" />
                <div className="grow"><b style={t.done ? { textDecoration: 'line-through' } : undefined}>{t.title}</b>
                  <span className="hint">{{ chores: 'Aufgabe', todo: 'To-Do', shopping: 'Einkauf' }[t.list]}{t.done ? ' · erledigt' : ''}</span></div>
              </button>
            );
          })}
          {!!d?.meals.length && <div className="sep">Essensplan</div>}
          {d?.meals.map((m) => (
            <button key={m.date + m.slot} className="res" onClick={() => { onClose(); go('meals'); }}>
              <Utensils size={22} color="var(--muted)" />
              <div className="grow"><b>{m.title}</b><span className="hint">{fmt(parseISO(m.date), 'EEE, d. MMM')}</span></div>
            </button>
          ))}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
