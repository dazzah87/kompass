// Urlaubstage je Person: wie viele im Jahr noch frei sind (Anspruch + Resturlaub − verplant). Jahr umschaltbar, soweit es
// der sichtbare Zeitraum berührt. Noch nichts eingetragen: nur der Verwalter sieht einen Hinweis, wo es geht.
import { useMemo, useState } from 'react';
import { fmtDays, leaveStates, type LeaveState } from '../../../shared/leave';
import type { Member } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useEvents } from '../../hooks';
import { cssVars } from '../ui';
import { SlideMark } from '../SlideMark';

export function LeaveCard({ years, people }: { years: number[]; people: Member[] }) {
  const { isAdmin, settings } = useApp();
  const [picked, setPicked] = useState<number | null>(null);
  const year = picked && years.includes(picked) ? picked : years[0]!;
  const tracked = people.filter((m) => m.leave?.days);
  const events = useEvents(new Date(`${year}-01-01T12:00:00`), new Date(`${year}-12-31T12:00:00`), tracked.length > 0);
  // Beim Wechsel stehen kurz noch die Termine des anderen Jahres da – dann lieber keine Zahl als eine falsche
  const list = events.isPlaceholderData ? undefined : events.data;
  const region = settings.holidays.region;
  const states = useMemo(() => list && leaveStates(people, list, year, region), [people, list, year, region]);
  if (!tracked.length)
    return isAdmin && people.length ? (
      <section className="side-box leave">
        <h3>Urlaubstage</h3>
        <p className="hint u-m-0">Trag bei jeder Person ein, wie viele Urlaubstage sie im Jahr hat – dann steht hier, was noch frei ist.</p>
        <a className="btn ghost sm" href="#/settings?tab=family">
          Eintragen
        </a>
      </section>
    ) : null;
  return (
    <section className="side-box leave">
      <div className="leave-head">
        <h3>Urlaubstage</h3>
        {years.length > 1 ? (
          <SlideMark className="seg" role="group" aria-label="Jahr">
            {years.map((y) => (
              <button key={y} type="button" className={y === year ? 'on' : ''} aria-pressed={y === year} onClick={() => setPicked(y)}>
                {y}
              </button>
            ))}
          </SlideMark>
        ) : (
          <b>{year}</b>
        )}
      </div>
      {tracked.map((m) => (
        <Row key={m.id} m={m} s={states?.get(m.id)} year={year} />
      ))}
    </section>
  );
}

function Row({ m, s, year }: { m: Member; s: LeaveState | undefined; year: number }) {
  const over = !!s && s.left < 0;
  return (
    <div className="leave-row" style={cssVars({ '--c': m.color, '--p': `${s ? Math.min(100, (s.planned / s.total) * 100) : 0}%` })}>
      <p>
        <span>{m.name}</span>
        <b className={over ? 'over' : ''}>{!s ? '…' : over ? `${fmtDays(-s.left)} zu viel` : `noch ${fmtDays(s.left)}`}</b>
      </p>
      <i aria-hidden>
        <i />
      </i>
      {s && (
        <small>
          {fmtDays(s.planned)} von {fmtDays(s.total)} verplant
          {s.carry > 0 && ` (inkl. ${fmtDays(s.carry)} aus ${year - 1})`}
        </small>
      )}
    </div>
  );
}
