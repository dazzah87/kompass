// Ferienbetreuung: je Schulferien-Abschnitt ein Streifen mit allen Arbeitstagen – wer hat Urlaub (Farbe des Elternteils),
// wo ist niemand bei den Kindern (offen) – und je Lücke ein Vorschlag, wer sie übernehmen könnte (mit „Eintragen“).
import { Backpack, CalendarPlus } from 'lucide-react';
import type { Care } from '../../../shared/vacationCare';
import type { Member } from '../../../shared/types';
import { initialsOf, memberLabel } from '../../../shared/initial';
import { addDay, weekday } from '../../../shared/zone';
import { cssVars } from '../ui';
import { PlanHead, range, n } from './planParts';

type AddFor = ((from: string, to: string, memberIds: string[]) => void) | null;

/** Mo–Fr der Ferien als Wochen-Zeilen (5 Spalten): Feiertage leer, sonst wer Urlaub hat */
function Strip({ c, parents }: { c: Care; parents: Member[] }) {
  const ini = initialsOf(parents);
  const cells: ({ day: string; free: string[] } | string)[] = Array.from({ length: Math.min(weekday(c.from), 6) - 1 }, (_, i) => `pad${i}`);
  for (let d = c.from; d <= c.to; d = addDay(d, 1)) if (weekday(d) <= 5) cells.push(c.days.find((x) => x.day === d) ?? `off${d}`);
  return (
    <div className="care-strip" aria-hidden>
      {cells.map((d) => {
        if (typeof d === 'string') return <i key={d} className="gap" />;
        const who = parents.filter((p) => d.free.includes(p.id));
        return (
          <i key={d.day} className={who.length > 1 ? 'all' : who.length ? 'one' : 'none'} style={who.length === 1 ? cssVars({ '--c': who[0]!.color }) : undefined}>
            {who.length > 1 ? '✓' : who.length ? ini.get(who[0]!.id) ?? '' : ''}
          </i>
        );
      })}
    </div>
  );
}

export function CareList({ cares, parents, add }: { cares: Care[]; parents: Member[]; add: AddFor }) {
  if (!cares.length) return null;
  const name = (id: string | null) => { const m = parents.find((p) => p.id === id); return m ? memberLabel(m) : ''; };
  const open = cares.filter((c) => c.open > 0).length;
  return (
    <section>
      <PlanHead icon={Backpack} tone="school" title="Ferienbetreuung" count={cares.length} sub={open ? `${open} Ferien noch mit Lücken` : 'Alle Ferien abgedeckt'} />
      {cares.map((c) => (
        <div key={c.from + c.name} className={`plan-item care${c.open ? ' open' : ''}`}>
          <b>{c.name}</b>
          <span>{range(c.from, c.to)} · {c.open ? `${c.open} von ${n(c.days.length, 'Arbeitstag', 'Arbeitstagen')} ohne Betreuung` : `${n(c.days.length, 'Arbeitstag', 'Arbeitstage')}, alle abgedeckt`}</span>
          <Strip c={c} parents={parents} />
          {c.gaps.map((g) => (
            <div key={g.from} className="care-gap">
              <small>offen {range(g.from, g.to)} · {n(g.days, 'Tag', 'Tage')}{g.suggest ? ` – Vorschlag: ${name(g.suggest)}` : ''}</small>
              {add && (
                <button type="button" className="btn ghost sm plan-add" onClick={() => add(g.from, g.to, g.suggest ? [g.suggest] : [])}
                  aria-label={`Urlaub ${range(g.from, g.to)} eintragen`}><CalendarPlus size={16} /> Eintragen</button>
              )}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
