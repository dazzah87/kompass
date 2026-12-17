// Startseite „Heute“ (Entwurf): was jetzt wichtig ist – als Tagesbühne (A) oder Familienzeitung (B).
import { useMemo, useState } from 'react';
import { addDays, startOfDay } from 'date-fns';
import { matches, useApp } from '../../ctx';
import { useEvents, useNow, useTodos } from '../../hooks';
import { focusDay, phaseOf } from '../../lib/today';
import { Paper } from './Paper';
import { Stage } from './Stage';
import '../../styles/today.css';

type Draft = 'stage' | 'paper';
const KEY = 'pk.todayDraft';
/** Entwurf aus der Adresse (#/today?paper) oder dem Gerät, sonst Bühne */
function initialDraft(): Draft {
  if (location.hash.includes('?paper')) return 'paper';
  if (location.hash.includes('?stage')) return 'stage';
  try {
    return localStorage.getItem(KEY) === 'paper' ? 'paper' : 'stage';
  } catch {
    return 'stage';
  }
}

export interface TodayData {
  now: Date;
  /** Heute bzw. abends schon morgen */
  day: Date;
  events: import('../../../shared/types').CalendarEvent[];
  openTodos: import('../../../shared/types').Todo[];
}

export function TodayView() {
  const { filter } = useApp();
  const now = useNow(60_000);
  const today = startOfDay(now);
  const events = useEvents(today, addDays(today, 1));
  const todos = useTodos();
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const pick = (d: Draft) => {
    setDraft(d);
    try {
      localStorage.setItem(KEY, d);
    } catch {
      /* egal */
    }
  };
  const list = useMemo(() => (events.data ?? []).filter((e) => matches(filter, e.memberIds)), [events.data, filter]);
  const openTodos = useMemo(() => (todos.data ?? []).filter((t) => t.list === 'todo' && !t.done), [todos.data]);
  const data: TodayData = { now, day: focusDay(now), events: list, openTodos };
  return (
    <div className={`td td-${draft}`} data-phase={phaseOf(now)}>
      {draft === 'stage' ? <Stage {...data} /> : <Paper {...data} />}
      <div className="td-switch" role="group" aria-label="Entwurf">
        <button className={draft === 'stage' ? 'on' : ''} aria-pressed={draft === 'stage'} onClick={() => pick('stage')}>
          A · Bühne
        </button>
        <button className={draft === 'paper' ? 'on' : ''} aria-pressed={draft === 'paper'} onClick={() => pick('paper')}>
          B · Zeitung
        </button>
      </div>
    </div>
  );
}
