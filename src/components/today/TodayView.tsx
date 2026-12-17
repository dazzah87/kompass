// Startseite „Heute“ (Entwurf): was jetzt wichtig ist – drei Varianten der Tagesbühne zum Auswählen.
import { useMemo, useState } from 'react';
import { addDays, startOfDay } from 'date-fns';
import type { CalendarEvent } from '../../../shared/types';
import { matches, useApp } from '../../ctx';
import { useEvents, useNow } from '../../hooks';
import { focusDay, phaseOf } from '../../lib/today';
import { Lanes } from './Lanes';
import { NextUp } from './NextUp';
import { PeopleCols } from './PeopleCols';
import '../../styles/today.css';

const VARIANTS = [
  { id: 'next', label: '1 · Als Nächstes' },
  { id: 'lanes', label: '2 · Fahrplan' },
  { id: 'people', label: '3 · Je Person' },
] as const;
type Variant = (typeof VARIANTS)[number]['id'];
const KEY = 'pk.todayDraft';
const isVariant = (v: string | null): v is Variant => VARIANTS.some((x) => x.id === v);

/** Variante aus der Adresse (#/today?lanes) oder dem Gerät, sonst „Als Nächstes“ */
function initial(): Variant {
  const q = location.hash.split('?')[1] ?? null;
  if (isVariant(q)) return q;
  try {
    const v = localStorage.getItem(KEY);
    return isVariant(v) ? v : 'next';
  } catch {
    return 'next';
  }
}

export interface TodayData {
  now: Date;
  /** Heute bzw. abends schon morgen */
  day: Date;
  evening: boolean;
  events: CalendarEvent[];
}

export function TodayView() {
  const { filter } = useApp();
  const now = useNow(60_000);
  const today = startOfDay(now);
  const events = useEvents(today, addDays(today, 1));
  const [variant, setVariant] = useState<Variant>(initial);
  const pick = (v: Variant) => {
    setVariant(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* egal */
    }
  };
  const list = useMemo(() => (events.data ?? []).filter((e) => matches(filter, e.memberIds)), [events.data, filter]);
  const evening = phaseOf(now) === 'evening';
  const data: TodayData = { now, day: focusDay(now), evening, events: list };
  return (
    <div className={`td td-${variant}`}>
      {variant === 'next' && <NextUp {...data} />}
      {variant === 'lanes' && <Lanes {...data} big />}
      {variant === 'people' && <PeopleCols {...data} />}
      <div className="td-switch" role="group" aria-label="Variante">
        {VARIANTS.map((v) => (
          <button key={v.id} className={variant === v.id ? 'on' : ''} aria-pressed={variant === v.id} onClick={() => pick(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
    </div>
  );
}
