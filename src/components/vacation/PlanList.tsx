// Seite „Planen“: was ansteht und was sich lohnt – Urlaube, Brückentage, Schulferien (mit/ohne Urlaub), Geburtstage.
// Tipps lassen sich mit einem Tipp als Urlaub eintragen (nur Eltern).
import { memberLabel } from '../../../shared/initial';
import type { ReactNode } from 'react';
import { Backpack, Cake, Lightbulb, Plane } from 'lucide-react';
import type { Member } from '../../../shared/types';
import type { Block, Bridge, Trip } from '../../../shared/vacation';
import { AddBtn, PlanHead as Head, n, range, short, type Add } from './planParts';

export function PlanList({ trips, bridges, blocks, birthdays, members, add, care, children }: {
  trips: Trip[]; bridges: Bridge[]; blocks: Block[]; birthdays: [string, string[]][]; members: Member[]; add: Add;
  /** Ferienbetreuung (mit Eltern) statt der Schulferien-Übersicht */
  care?: ReactNode;
  /** oben in der Liste (z. B. Urlaubstage je Elternteil) */
  children?: ReactNode;
}) {
  const who = (ids: string[]) => (ids.length ? ids.map((id) => members.find((m) => m.id === id)).filter((m) => m !== undefined).map(memberLabel).join(', ') : 'Familie');
  return (
    <div className="plan-list">
      <div className="plan-col">
      {children}
      <section>
        <Head icon={Plane} tone="vac" title="Urlaube" count={trips.length} sub={trips.length ? `${n(trips.reduce((a, t) => a + t.workdays, 0), 'Urlaubstag', 'Urlaubstage')} verplant` : undefined} />
        {trips.length === 0 && <p className="hint">Noch kein Urlaub eingetragen. Tipp: Termin mit Häkchen „Urlaub“ – oder „Urlaub“ im Titel eines ganztägigen Termins.</p>}
        {trips.map((t) => (
          <div key={t.from + t.title} className={`plan-item${t.shared ? ' shared' : ''}`}>
            <b>{t.title}</b>
            <span>{range(t.from, t.to)} · {n(t.days, 'Tag', 'Tage')}{t.workdays ? ` · ${n(t.workdays, 'Urlaubstag', 'Urlaubstage')}` : ''}</span>
            <small>{t.shared ? 'gemeinsam' : 'einzeln'} · {who(t.memberIds)}</small>
          </div>
        ))}
      </section>
      </div>
      <div className="plan-col">
      {bridges.length > 0 && (
        <section>
          <Head icon={Lightbulb} tone="bridge" title="Brückentage" count={bridges.length} sub="Mit wenig Urlaub lange frei" />
          {bridges.map((b) => (
            <div key={b.take.join()} className="plan-item">
              <b>{n(b.take.length, 'Urlaubstag', 'Urlaubstage')} ⇒ {b.total} Tage frei</b>
              <span>{b.reason}: frei {range(b.from, b.to)}</span>
              <small>nehmen: {b.take.map(short).join(', ')}{b.inSchoolHolidays ? ' · Kinder haben Ferien' : ''}</small>
              <AddBtn add={add} from={b.take[0]!} to={b.take[b.take.length - 1]!} label={`Brückentag ${b.reason} als Urlaub eintragen`} />
            </div>
          ))}
        </section>
      )}
      {birthdays.length > 0 && (
        <section>
          <Head icon={Cake} tone="bday" title="Geburtstage" count={birthdays.length} />
          {birthdays.map(([d, names]) => <div key={d} className="plan-item"><span>🎂 {short(d)} · {names.join(', ')}</span></div>)}
        </section>
      )}
      </div>
      <div className="plan-col">
      {care ?? (blocks.length > 0 && (
        <section>
          <Head icon={Backpack} tone="school" title="Schulferien" count={blocks.length} sub={`${blocks.filter((s) => s.covered < s.workdays).length} noch nicht ganz mit Urlaub`} />
          {blocks.map((s) => (
            <div key={s.from + s.name} className={`plan-item${s.workdays > s.covered ? ' open' : ''}`}>
              <b>{s.name}</b>
              <span>{range(s.from, s.to)} · {n(s.workdays, 'Arbeitstag', 'Arbeitstage')}</span>
              <small>{s.covered === 0 ? 'noch ohne Urlaub' : s.covered >= s.workdays ? 'ganz mit Urlaub' : `${s.covered} davon mit Urlaub`}</small>
              {s.covered < s.workdays && <AddBtn add={add} from={s.from} to={s.to} label={`${s.name} als Urlaub eintragen`} />}
            </div>
          ))}
        </section>
      ))}
      </div>
    </div>
  );
}
