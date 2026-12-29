// Zwölf kleine Monate: Wochenende, Feiertage, Schulferien, Urlaub, Dienstreisen und Geburtstage auf einen Blick (nur ansehen).
import { useRef, useState } from 'react';
import type { Member } from '../../../shared/types';
import type { PlanDay } from '../../../shared/vacation';
import { awayPaint } from '../../../shared/vacationAway';
import { tripWho } from '../../../shared/vacationFeed';
import { addDay, weekday } from '../../../shared/zone';
import { yearKeyDay } from '../../lib/yearKeys';
import { cssVars } from '../ui';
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
    p.away.length && 'away',
    p.birthdays.length && 'bday',
    today && 'today',
    picked && 'picked',
  ]
    .filter(Boolean)
    .join(' ');
}

function label(day: string, p: PlanDay | undefined, members: Member[]): string {
  const parts = [
    p?.holiday,
    p?.school && `Schulferien: ${p.school}`,
    ...(p?.vacation.map((v) => v.title) ?? []),
    ...(p?.away.map((a) => (a.memberIds.length ? `${a.title} (${tripWho(members, a.memberIds)})` : a.title)) ?? []),
    ...(p?.birthdays.map((b) => `🎂 ${b}`) ?? []),
  ];
  return [`${Number(day.slice(8))}.${Number(day.slice(5, 7))}.`, ...parts.filter(Boolean)].join(' · ');
}

type MonthProps = {
  first: string;
  days: Map<string, PlanDay>;
  members: Member[];
  today: string;
  picked: string | null;
  stop: string | null;
};
function Month({ first, days, members, today, picked, stop }: MonthProps) {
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
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const p = days.get(d);
          return (
            <span
              key={d}
              data-day={d}
              className={cls(p, d === today, d === picked)}
              style={p?.away.length ? cssVars({ '--away': awayPaint(p.away, members) }) : undefined}
              title={label(d, p, members)}
              // wählbar (`stop` gesetzt): ein Knopf je Tag, aber nur einer in der Tab-Reihe – weiter geht es mit den Pfeilen
              {...(stop && {
                role: 'button',
                tabIndex: d === stop ? 0 : -1,
                'aria-label': label(d, p, members),
                'aria-pressed': d === picked,
              })}
            >
              {Number(d.slice(8))}
            </span>
          );
        })}
      </div>
    </section>
  );
}

/** months = erster Tag jedes Monats (YYYY-MM-01); onDay = Tag angetippt (Urlaub eintragen), picked = gewählter erster Tag */
export function YearGrid({
  months,
  days,
  members,
  today,
  onDay,
  picked = null,
}: {
  months: string[];
  days: Map<string, PlanDay>;
  members: Member[];
  today: string;
  onDay?: (day: string) => void;
  picked?: string | null;
}) {
  // ein Klick-Empfänger fürs ganze Jahr statt 365 einzelner
  const click = onDay
    ? (e: React.MouseEvent) => {
        const d = (e.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day;
        if (!d) return;
        setAt(d);
        onDay(d);
      }
    : undefined;
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<string | null>(null);
  const first = months[0] ?? today;
  const end = addDay(`${(months.at(-1) ?? today).slice(0, 7)}-28`, 4); // sicher im Folgemonat
  const last = addDay(`${end.slice(0, 7)}-01`, -1);
  const inside = (d: string | null) => (d && d >= first && d <= last ? d : null);
  const stop = onDay ? (inside(at) ?? inside(picked) ?? inside(today) ?? first) : null;
  const keys = (e: React.KeyboardEvent) => {
    if (!onDay || !stop) return;
    const next = yearKeyDay(e.key, stop, first, last);
    if (next) {
      setAt(next);
      box.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') onDay(stop);
    else return;
    e.preventDefault();
  };
  return (
    <div ref={box} className={`year-grid${onDay ? ' pickable' : ''}`} onClick={click} onKeyDown={keys}>
      {months.map((m) => (
        <Month key={m} first={m} days={days} members={members} today={today} picked={picked} stop={stop} />
      ))}
    </div>
  );
}

const LEGEND = [
  ['va', 'Urlaub (gemeinsam)'],
  ['vp', 'Urlaub (einzeln)'],
  ['away', 'Dienstreise'],
  ['ho', 'Feiertag'],
  ['sc', 'Schulferien'],
  ['bday', 'Geburtstag'],
] as const;

/** Nur erklären, was in den gezeigten Monaten vorkommt – sonst schiebt die Legende am iPhone das Jahr nach unten */
export function Legend({ days, months }: { days: Map<string, PlanDay>; months: string[] }) {
  const shown = new Set(months.map((m) => m.slice(0, 7)));
  const used = new Set([...days].flatMap(([d, p]) => (shown.has(d.slice(0, 7)) ? cls(p, false, false).split(' ') : [])));
  const list = LEGEND.filter(([c]) => used.has(c));
  if (!list.length) return null;
  return (
    <div className="y-legend" aria-label="Legende">
      {list.map(([c, text]) => (
        <span key={c}>
          <i className={`yd ${c}`} /> {text}
        </span>
      ))}
    </div>
  );
}
