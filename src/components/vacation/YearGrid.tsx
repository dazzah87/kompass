// Zwölf kleine Monate: Wochenende, Feiertage, Schulferien, Urlaub und Geburtstage auf einen Blick (nur ansehen).
import type { PlanDay } from '../../../shared/vacation';
import { addDay, weekday } from '../../../shared/zone';
import { MONTHS } from './planParts';

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** Ein Tag als Klassen: Reihenfolge = was am meisten zählt, bekommt die Fläche (Urlaub > Feiertag > Ferien) */
function cls(p: PlanDay | undefined, today: boolean, picked: boolean): string {
  if (!p) return 'yd';
  return [
    'yd',
    p.weekend && 'we',
    p.school && 'sc',
    p.holiday && 'ho',
    p.vacation.length && (p.vacation.some((v) => v.shared) ? 'va' : 'vp'),
    p.birthdays.length && 'bday',
    today && 'today',
    picked && 'picked',
  ]
    .filter(Boolean)
    .join(' ');
}

function label(day: string, p: PlanDay | undefined): string {
  const parts = [
    p?.holiday,
    p?.school && `Schulferien: ${p.school}`,
    ...(p?.vacation.map((v) => v.title) ?? []),
    ...(p?.birthdays.map((b) => `🎂 ${b}`) ?? []),
  ];
  return [`${Number(day.slice(8))}.${Number(day.slice(5, 7))}.`, ...parts.filter(Boolean)].join(' · ');
}

function Month({ first, days, today, picked }: { first: string; days: Map<string, PlanDay>; today: string; picked: string | null }) {
  const cells: (string | null)[] = Array.from({ length: weekday(first) - 1 }, () => null);
  for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDay(d, 1)) cells.push(d);
  return (
    <section className="ym" aria-label={`${MONTHS[Number(first.slice(5, 7)) - 1]} ${first.slice(0, 4)}`}>
      <h3>
        {MONTHS[Number(first.slice(5, 7)) - 1]} <small>{first.slice(0, 4)}</small>
      </h3>
      <div className="ym-grid">
        {WD.map((w) => (
          <span key={w} className="ym-wd" aria-hidden>
            {w.slice(0, 1)}
          </span>
        ))}
        {cells.map((d, i) =>
          d ? (
            <span key={d} data-day={d} className={cls(days.get(d), d === today, d === picked)} title={label(d, days.get(d))}>
              {Number(d.slice(8))}
            </span>
          ) : (
            <span key={`e${i}`} />
          ),
        )}
      </div>
    </section>
  );
}

/** months = erster Tag jedes Monats (YYYY-MM-01); onDay = Tag angetippt (Urlaub eintragen), picked = gewählter erster Tag */
export function YearGrid({
  months,
  days,
  today,
  onDay,
  picked = null,
}: {
  months: string[];
  days: Map<string, PlanDay>;
  today: string;
  onDay?: (day: string) => void;
  picked?: string | null;
}) {
  // ein Klick-Empfänger fürs ganze Jahr statt 365 einzelner
  const click = onDay
    ? (e: React.MouseEvent) => {
        const d = (e.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day;
        if (d) onDay(d);
      }
    : undefined;
  return (
    <div className={`year-grid${onDay ? ' pickable' : ''}`} onClick={click}>
      {months.map((m) => (
        <Month key={m} first={m} days={days} today={today} picked={picked} />
      ))}
    </div>
  );
}

export function Legend({ school }: { school: boolean }) {
  return (
    <div className="y-legend" aria-label="Legende">
      <span>
        <i className="yd va" /> Urlaub (gemeinsam)
      </span>
      <span>
        <i className="yd vp" /> Urlaub (einzeln)
      </span>
      <span>
        <i className="yd ho" /> Feiertag
      </span>
      {school && (
        <span>
          <i className="yd sc" /> Schulferien
        </span>
      )}
      <span>
        <i className="yd bday" /> Geburtstag
      </span>
    </div>
  );
}
