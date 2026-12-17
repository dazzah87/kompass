// Startseite: der Fahrplan eines Tages – Kopf mit Tag vor/zurück und „Neuer Termin“, Ganztägiges, darunter die Bahnen je Person.
import { useMemo, useState } from 'react';
import { addDays, addHours, startOfDay, startOfHour } from 'date-fns';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useApp } from '../../ctx';
import { useEvents } from '../../hooks';
import { eventColor, fmt } from '../../lib/date';
import { dayItems } from '../../lib/today';
import { cssVars } from '../ui';
import { PlanLanes } from './PlanLanes';

export function PlanPanel({ now }: { now: Date }) {
  const { members, canCreate, openEvent } = useApp();
  const [shift, setShift] = useState(0);
  const day = startOfDay(addDays(now, shift));
  const events = useEvents(day, addDays(day, 1));
  const list = useMemo(() => events.data ?? [], [events.data]);
  const { banners } = dayItems(list, day);
  return (
    <section className="hb-week hb-plan" aria-label="Fahrplan">
      <header className="hb-week-head">
        <h2>{shift === 0 ? 'Heute' : fmt(day, 'EEEE, d. MMMM')}</h2>
        <div className="hb-week-nav">
          <button className="hb-round press" onClick={() => setShift(shift - 1)} aria-label="Vorheriger Tag">
            <ChevronLeft size={20} />
          </button>
          <button className="hb-round press" onClick={() => setShift(shift + 1)} aria-label="Nächster Tag">
            <ChevronRight size={20} />
          </button>
          <button className="hb-pill press" onClick={() => setShift(0)} disabled={shift === 0}>
            Heute
          </button>
          {canCreate && (
            <button
              className="hb-pill hb-primary press"
              onClick={() => openEvent({ start: shift === 0 ? addHours(startOfHour(now), 1) : addHours(day, 9) })}
            >
              <Plus size={20} /> Neuer Termin
            </button>
          )}
        </div>
      </header>
      {banners.length > 0 && (
        <div className="hb-banners">
          {banners.map((e) => (
            <button key={e.id} className="hb-banner press" style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
              <small>Ganztägig</small>
              <b>{e.title}</b>
            </button>
          ))}
        </div>
      )}
      <PlanLanes events={list} day={day} now={now} live={shift === 0} />
    </section>
  );
}
