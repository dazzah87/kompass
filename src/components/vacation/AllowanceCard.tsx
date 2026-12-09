// Urlaubsansicht: Urlaubstage je Elternteil – Jahresanspruch (von Eltern eingetragen) und wie viele schon verplant sind.
// Zählt Arbeitstage mit eigenem oder Familien-Urlaub (ohne Wochenende/Feiertage) im ganzen Kalenderjahr.
import { memberLabel } from '../../../shared/initial';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarCheck } from 'lucide-react';
import { PlanHead } from './planParts';
import { vacationUsed } from '../../../shared/vacation';
import type { Member } from '../../../shared/types';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useEvents } from '../../hooks';

const yearRange = (y: number) => [new Date(y, 0, 1, 12), new Date(y, 11, 31, 12)] as const;

function YearRow({ year, parents, edit }: { year: number; parents: Member[]; edit: boolean }) {
  const events = useEvents(...yearRange(year));
  const qc = useQueryClient();
  const setDays = async (m: Member, n: number) => {
    await api.updateMember(m.id, { vacationDays: n });
    await qc.invalidateQueries({ queryKey: ['members'] });
  };
  return (
    <>
      {parents.map((m) => {
        const used = events.data ? vacationUsed(events.data, m.id, year) : null;
        const total = m.vacationDays ?? 0;
        const left = total - (used ?? 0);
        return (
          <div key={m.id} className={`plan-item allowance${total && left < 0 ? ' over' : ''}`}>
            <b>{memberLabel(m)} · {year}</b>
            {total ? <span>{used ?? '…'} von {total} Urlaubstagen verplant · <b>{left < 0 ? `${-left} zu viel` : `noch ${left}`}</b></span>
              : <span className="hint">{used ?? '…'} Urlaubstage verplant{edit ? ' – Jahresanspruch eintragen:' : ''}</span>}
            {total > 0 && <span className="bar" aria-hidden><i style={{ width: `${Math.min(100, ((used ?? 0) / total) * 100)}%` }} /></span>}
            {edit && (
              <label className="row allowance-edit">Anspruch
                <input className="inline-input" type="number" inputMode="numeric" min={0} max={100} defaultValue={total || ''} placeholder="z. B. 30" aria-label={`Urlaubstage im Jahr für ${m.name}`}
                  onBlur={(e) => { const n = Number(e.target.value || 0); if (Number.isInteger(n) && n >= 0 && n <= 100 && n !== total) void setDays(m, n); }} />
                Tage
              </label>
            )}
          </div>
        );
      })}
    </>
  );
}

/** years = Kalenderjahre im angezeigten Zeitraum (meist dieses und nächstes) */
export function AllowanceCard({ years }: { years: number[] }) {
  const { members, canManage } = useApp();
  const parents = members.filter((m) => m.parent);
  if (!parents.length) return null;
  // ohne eingetragenen Anspruch nur das aktuelle Jahr (Eltern sehen das Eingabefeld)
  const tracked = parents.some((m) => m.vacationDays);
  if (!tracked && !canManage) return null;
  return (
    <section>
      <PlanHead icon={CalendarCheck} tone="vac" title="Urlaubstage" count={0} sub="Anspruch je Elternteil und Jahr" />
      {(tracked ? years : years.slice(0, 1)).map((y) => <YearRow key={y} year={y} parents={parents} edit={canManage && y === years[0]} />)}
    </section>
  );
}
