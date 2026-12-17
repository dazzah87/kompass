// Startseite: die Woche der Familie – Personen zum Filtern, je Tag eine Spalte mit weichen Terminkarten, heute mit „Jetzt“-Linie.
import { useMemo, useState } from 'react';
import { addDays, addHours, startOfHour } from 'date-fns';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { matches, useApp } from '../../ctx';
import { useEvents } from '../../hooks';
import { fmt } from '../../lib/date';
import { weekOf } from '../../lib/today';
import { DayColumn } from './DayColumn';
import { PersonChips } from './PersonChips';

export function WeekPanel({ now }: { now: Date }) {
  const { filter, canCreate, openEvent } = useApp();
  const [shift, setShift] = useState(0);
  const days = weekOf(addDays(now, shift * 7));
  const first = days[0]!;
  const events = useEvents(first, days[6]!);
  const list = useMemo(() => (events.data ?? []).filter((e) => matches(filter, e.memberIds)), [events.data, filter]);
  // Titel nach dem Donnerstag der Woche (dort liegt die Kalenderwoche)
  const title = fmt(days[3]!, 'MMMM yyyy');
  return (
    <section className="hb-week" aria-label="Woche">
      <header className="hb-week-head">
        <h2>{title}</h2>
        <div className="hb-week-nav">
          <button className="hb-round press" onClick={() => setShift(shift - 1)} aria-label="Vorige Woche">
            <ChevronLeft size={20} />
          </button>
          <button className="hb-round press" onClick={() => setShift(shift + 1)} aria-label="Nächste Woche">
            <ChevronRight size={20} />
          </button>
          <button className="hb-pill press" onClick={() => setShift(0)} disabled={shift === 0}>
            Diese Woche
          </button>
          {canCreate && (
            <button className="hb-pill hb-primary press" onClick={() => openEvent({ start: addHours(startOfHour(now), 1) })}>
              <Plus size={20} /> Neuer Termin
            </button>
          )}
        </div>
      </header>
      <PersonChips />
      <div className="hb-days">
        {days.map((d) => (
          <DayColumn key={d.getTime()} day={d} now={now} events={list} />
        ))}
      </div>
    </section>
  );
}
