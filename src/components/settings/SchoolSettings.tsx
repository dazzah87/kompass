// Reiter „Kinder“ → Stundenplan: fuer welche Kinder es Plaene gibt, mit direktem Weg zum Anlegen/Bearbeiten.
import { Backpack } from 'lucide-react';
import { isKidAmong } from '../../../shared/timetable';
import { useApp } from '../../ctx';
import { useTimetables } from '../../hooks';
import { dayKey } from '../../lib/date';
import { schoolEditLink } from '../../lib/schoolLink';
import { cssVars, Face } from '../ui';
import { Card } from './common';

export function SchoolSettings() {
  const { members } = useApp();
  const plans = useTimetables().data ?? [];
  const kids = members.filter((m) => isKidAmong(m, members, dayKey(new Date())) || plans.some((p) => p.memberId === m.id));
  return (
    <Card title="Stundenplan" hint="Nur für Kinder. Stunden, Zeiten und „gilt ab“ (z. B. neues Schuljahr) im Plan selbst.">
      {kids.length === 0 && <div className="empty">Keine Kinder – Personen ohne Eltern-Login unter Familie anlegen.</div>}
      {kids.map((m) => {
        const n = plans.filter((p) => p.memberId === m.id).length;
        return (
          <div key={m.id} className="list-item">
            <span className="kid-face sm" style={cssVars({ '--c': m.color })}>
              <Face member={m} />
            </span>
            <div className="grow">
              <b>{m.name}</b>
              <span className="hint">{n ? `${n} ${n === 1 ? 'Plan' : 'Pläne'}` : 'Noch kein Plan'}</span>
            </div>
            <a className="btn ghost sm" href={n ? '#/school' : schoolEditLink(m.id)}>
              <Backpack size={16} /> {n ? 'Ansehen' : 'Anlegen'}
            </a>
          </div>
        );
      })}
    </Card>
  );
}
