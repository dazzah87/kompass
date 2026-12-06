// Urlaubsansicht: zwölf Monate auf einen Blick (Urlaube, Schulferien, Feiertage, Geburtstage) + Tipps zum Planen.
// Eigene Ansicht in der Leiste, nur wenn eingeschaltet (Einstellungen → Allgemein → Urlaubsansicht).
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plane } from 'lucide-react';
import { bridges, monthsFrom, planDays, schoolBlocks, trips } from '../../../shared/vacation';
import { addDay } from '../../../shared/zone';
import { useApp } from '../../ctx';
import { useEvents } from '../../hooks';
import { dayKey } from '../../lib/date';
import { AllowanceCard } from './AllowanceCard';
import { PlanList } from './PlanList';
import { Legend, YearGrid } from './YearGrid';

const atNoon = (d: string) => new Date(`${d}T12:00:00`);

export function VacationView() {
  const { members, canManage, openEvent, settings, go } = useApp();
  const [shift, setShift] = useState(0);
  // Urlaub direkt im Jahr: ersten Tag antippen, dann den letzten ⇒ Formular (Eltern)
  const [pick, setPick] = useState<string | null>(null);
  const today = dayKey(new Date());
  const months = monthsFrom(today, shift);
  const from = months[0]!;
  const to = addDay(monthsFrom(months[11]!, 1)[0]!, -1);
  const events = useEvents(atNoon(from), atNoon(to));
  const plan = useMemo(() => {
    const list = events.data ?? [];
    const days = planDays(list, from, to);
    const upcoming = from > today ? from : today;
    const birthdays = [...days].filter(([d, p]) => d >= upcoming && p.birthdays.length).map(([d, p]) => [d, p.birthdays] as [string, string[]]);
    return {
      days, trips: trips(list, days).filter((t) => t.to >= today),
      bridges: bridges(days).filter((b) => b.take[0]! >= upcoming),
      blocks: schoolBlocks(days).filter((s) => s.to >= upcoming), birthdays,
    };
  }, [events.data, from, to, today]);
  const add = canManage ? (a: string, b: string) => openEvent({ start: atNoon(a), end: atNoon(b), vacation: true }) : null;
  const title = `${fmtMonth(from)} – ${fmtMonth(months[11]!)}`;
  return (
    <div className="vacation">
      <div className="vac-head">
        <button className="btn ghost sm press" onClick={() => setShift(shift - 1)} aria-label="Einen Monat zurück"><ChevronLeft size={20} /></button>
        <h2>{title}</h2>
        <button className="btn ghost sm press" onClick={() => setShift(shift + 1)} aria-label="Einen Monat weiter"><ChevronRight size={20} /></button>
        {shift !== 0 && <button className="btn ghost sm" onClick={() => setShift(0)}>Ab heute</button>}
        <span className="grow" />
        {add && <button className="btn sm" onClick={() => add(today, addDay(today, 6))}><Plane size={16} /> Urlaub eintragen</button>}
      </div>
      {!settings.holidays.school && (
        <div className="note row">
          <span className="grow">Schulferien sind aus – sie lassen sich in den Einstellungen unter „Kalender“ einschalten.</span>
          {canManage && <button className="btn ghost sm" onClick={() => go('settings')}>Einstellungen</button>}
        </div>
      )}
      <Legend school={settings.holidays.school} />
      {add && (
        <div className={`vac-pick${pick ? ' on' : ''}`} role="status">
          {pick ? <>Beginn {fmtDay(pick)} – jetzt den letzten Urlaubstag antippen <button className="btn ghost sm" onClick={() => setPick(null)}>Abbrechen</button></>
            : 'Tipp: ersten und letzten Urlaubstag im Kalender antippen.'}
        </div>
      )}
      <div className="vac-body">
        <YearGrid months={months} days={plan.days} today={today} picked={pick}
          onDay={add ? (d) => { if (!pick) return setPick(d); setPick(null); add(d < pick ? d : pick, d < pick ? pick : d); } : undefined} />
        <PlanList trips={plan.trips} bridges={plan.bridges} blocks={plan.blocks} birthdays={plan.birthdays} members={members} add={add}>
          <AllowanceCard years={[...new Set(months.map((m) => Number(m.slice(0, 4))))]} />
        </PlanList>
      </div>
    </div>
  );
}

const MONTHS = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sept', 'Okt', 'Nov', 'Dez'];
const fmtMonth = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const fmtDay = (d: string) => `${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`;
