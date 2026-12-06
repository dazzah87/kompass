// Rechts neben dem Jahr: was ansteht und was sich lohnt – Urlaube, Brückentage, Schulferien (mit/ohne Urlaub), Geburtstage.
// Tipps lassen sich mit einem Tipp als Urlaub eintragen (nur Eltern).
import { memberLabel } from '../../../shared/initial';
import type { ReactNode } from 'react';
import { Backpack, Cake, CalendarPlus, Lightbulb, Plane, type LucideIcon } from 'lucide-react';
import type { Member } from '../../../shared/types';
import type { Block, Bridge, Trip } from '../../../shared/vacation';
import { weekday } from '../../../shared/zone';

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const short = (d: string) => `${WD[weekday(d) - 1]} ${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`;
const range = (a: string, b: string) => (a === b ? short(a) : `${short(a)} – ${short(b)}`);
const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

type Add = ((from: string, to: string) => void) | null;

/** Abschnitts-Kopf rechts: Symbol in der Farbe aus der Legende, Titel groß, Anzahl als Zahl, darunter eine Zeile Zusammenfassung */
function Head({ icon: Icon, tone, title, count, sub }: { icon: LucideIcon; tone: string; title: string; count: number; sub?: string }) {
  return (
    <header className={`plan-head ${tone}`}>
      <span className="plan-ico" aria-hidden><Icon size={18} /></span>
      <span className="plan-title"><h3>{title}</h3>{sub && <small>{sub}</small>}</span>
      {count > 0 && <span className="plan-count" aria-label={`${count} Einträge`}>{count}</span>}
    </header>
  );
}

function AddBtn({ add, from, to, label }: { add: Add; from: string; to: string; label: string }) {
  if (!add) return null;
  return <button type="button" className="btn ghost sm plan-add" onClick={() => add(from, to)} aria-label={label}><CalendarPlus size={16} /> Eintragen</button>;
}

export function PlanList({ trips, bridges, blocks, birthdays, members, add, children }: {
  trips: Trip[]; bridges: Bridge[]; blocks: Block[]; birthdays: [string, string[]][]; members: Member[]; add: Add;
  /** oben in der Liste (z. B. Urlaubstage je Elternteil) */
  children?: ReactNode;
}) {
  const who = (ids: string[]) => (ids.length ? ids.map((id) => members.find((m) => m.id === id)).filter((m) => m !== undefined).map(memberLabel).join(', ') : 'Familie');
  return (
    <div className="plan-list">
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
      {blocks.length > 0 && (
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
      )}
      {birthdays.length > 0 && (
        <section>
          <Head icon={Cake} tone="bday" title="Geburtstage" count={birthdays.length} />
          {birthdays.map(([d, names]) => <div key={d} className="plan-item"><span>🎂 {short(d)} · {names.join(', ')}</span></div>)}
        </section>
      )}
    </div>
  );
}
