// Urlaubsansicht in zwei Seiten: „Jahr“ = zwölf Monate auf einen Blick (Urlaube, Dienstreisen, Schulferien, Feiertage, Geburtstage),
// „Planen“ = Liste nach Datum: Ferien mit Betreuung, Brückentage, Urlaube, Geburtstage, Urlaubstage je Person (LeaveCard).
// Eigene Ansicht in der Leiste, nur wenn eingeschaltet (Einstellungen → Funktionen → Urlaubsansicht).
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plane } from 'lucide-react';
import { bridges, careBlocks, lastKitaDay, monthsFrom, planDays, schoolBlocks, trips } from '../../../shared/vacation';
import { careGivers, holidayCare } from '../../../shared/vacationCare';
import { planFeed } from '../../../shared/vacationFeed';
import { awayTrips, bothAway } from '../../../shared/vacationAway';
import { addDay } from '../../../shared/zone';
import { useApp } from '../../ctx';
import { useEvents } from '../../hooks';
import { dayKey } from '../../lib/date';
import { PlanList } from './PlanList';
import { Legend, YearGrid } from './YearGrid';
import { SlideMark } from '../SlideMark';

const atNoon = (d: string) => new Date(`${d}T12:00:00`);

export function VacationView() {
  const { members, canManage, openEvent, settings, go } = useApp();
  const [shift, setShift] = useState(0);
  const [page, setPage] = useState<'year' | 'plan'>('year');
  // Urlaub direkt im Jahr: ersten Tag antippen, dann den letzten ⇒ Formular (Eltern)
  const [pick, setPick] = useState<string | null>(null);
  const today = dayKey(new Date());
  const months = monthsFrom(today, shift);
  const from = months[0]!;
  // „Planen“ reicht einen Monat weiter (13 Monate): im Dezember stehen auch die Weihnachtsferien des nächsten Jahres drin
  const last = page === 'plan' ? monthsFrom(months[11]!, 1)[0]! : months[11]!;
  const to = addDay(monthsFrom(last, 1)[0]!, -1);
  const events = useEvents(atNoon(from), atNoon(to));
  // Ein Jahr voraus nur für „Kita geschlossen“: ob Schulferien schon zählen, hängt nicht vom Blättern ab.
  // Nur auf „Planen“ laden – „Jahr“ braucht es nicht (spart dem Wand-iPad ein Jahr Termine)
  const ahead = useEvents(atNoon(addDay(to, 1)), atNoon(addDay(to, 366)), page === 'plan');
  const kitaUntil = useMemo(() => lastKitaDay(ahead.data ?? []), [ahead.data]);
  const plan = useMemo(() => {
    const list = events.data ?? [];
    const days = planDays(list, from, to);
    const upcoming = from > today ? from : today;
    const birthdays = [...days]
      .filter(([d, p]) => d >= upcoming && p.birthdays.length)
      .map(([d, p]) => [d, p.birthdays] as [string, string[]]);
    return {
      days,
      trips: trips(list, days).filter((t) => t.to >= today),
      business: awayTrips(list).filter((t) => t.to >= today),
      bridges: bridges(days).filter((b) => b.take[0]! >= upcoming),
      blocks: schoolBlocks(days).filter((s) => s.to >= upcoming),
      kita: schoolBlocks(days, 'kita').filter((s) => s.to >= upcoming),
      birthdays,
    };
  }, [events.data, from, to, today]);
  const parents = useMemo(() => careGivers(members, today), [members, today]);
  // Kita-Kind: Betreuung nach den Schließzeiten (Termine „Kita geschlossen“), sonst nach den Schulferien
  const basis = plan.kita.length || kitaUntil ? 'kita' : 'school';
  const cares = useMemo(
    () =>
      holidayCare(
        plan.days,
        careBlocks(plan.kita, plan.blocks, kitaUntil),
        parents.map((m) => m.id),
      ),
    [plan, parents, kitaUntil],
  );
  const both = useMemo(
    () =>
      bothAway(
        plan.days,
        parents.map((m) => m.id),
        plan.business,
      ).filter((b) => b.to >= today),
    [plan, parents, today],
  );
  const feed = useMemo(() => planFeed(cares, plan.bridges, plan.trips, plan.birthdays, plan.business, both), [cares, plan, both]);
  const addFor = canManage
    ? (a: string, b: string, memberIds?: string[]) =>
        openEvent({ start: atNoon(a), end: atNoon(b), vacation: true, ...(memberIds ? { memberIds } : {}) })
    : null;
  const add = addFor && ((a: string, b: string) => addFor(a, b));
  const title = `${fmtMonth(from)} – ${fmtMonth(last)}`;
  return (
    <div className="vacation">
      <div className="vac-head">
        <SlideMark className="seg" role="tablist" aria-label="Seite">
          <button role="tab" aria-selected={page === 'year'} className="press" onClick={() => setPage('year')}>
            Jahr
          </button>
          <button role="tab" aria-selected={page === 'plan'} className="press" onClick={() => setPage('plan')}>
            Planen
          </button>
        </SlideMark>
        <div className="period">
          <button className="ctl press" onClick={() => setShift(shift - 1)} aria-label="Einen Monat zurück">
            <ChevronLeft size={20} />
          </button>
          <h2>{title}</h2>
          <button className="ctl press" onClick={() => setShift(shift + 1)} aria-label="Einen Monat weiter">
            <ChevronRight size={20} />
          </button>
        </div>
        {shift !== 0 && (
          <button className="btn ghost sm" onClick={() => setShift(0)}>
            Ab heute
          </button>
        )}
        <span className="grow" />
        {add && (
          <button className="btn sm" onClick={() => add(today, addDay(today, 6))}>
            <Plane size={16} /> Urlaub eintragen
          </button>
        )}
      </div>
      {!settings.holidays.school && (
        <div className="note row u-m-0">
          <span className="grow">Schulferien sind aus – sie lassen sich in den Einstellungen unter „Kalender“ einschalten.</span>
          {canManage && (
            <button className="btn ghost sm" onClick={() => go('settings')}>
              Einstellungen
            </button>
          )}
        </div>
      )}
      {page === 'year' ? (
        <>
          <div className="vac-bar">
            <Legend school={settings.holidays.school} />
            {add && (
              <div className={`vac-pick${pick ? ' on' : ''}`} role="status">
                {pick ? (
                  <>
                    Beginn {fmtDay(pick)} – jetzt den letzten Urlaubstag antippen{' '}
                    <button className="btn ghost sm" onClick={() => setPick(null)}>
                      Abbrechen
                    </button>
                  </>
                ) : (
                  'Tipp: ersten und letzten Urlaubstag im Kalender antippen.'
                )}
              </div>
            )}
          </div>
          <YearGrid
            months={months}
            days={plan.days}
            members={members}
            today={today}
            picked={pick}
            onDay={
              add
                ? (d) => {
                    if (!pick) return setPick(d);
                    setPick(null);
                    add(d < pick ? d : pick, d < pick ? pick : d);
                  }
                : undefined
            }
          />
        </>
      ) : (
        <PlanList
          feed={feed}
          cares={cares}
          basis={basis}
          school={settings.holidays.school}
          days={plan.days}
          members={members}
          parents={parents}
          business={plan.business}
          add={addFor}
        />
      )}
    </div>
  );
}

const MONTHS = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sept', 'Okt', 'Nov', 'Dez'];
const fmtMonth = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const fmtDay = (d: string) => `${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`;
