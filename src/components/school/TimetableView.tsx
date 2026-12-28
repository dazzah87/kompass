import { useEffect, useState } from 'react';
import { parseISO } from 'date-fns';
import { CalendarClock, CopyPlus, Pencil, Plus } from 'lucide-react';
import { holidaysOn } from '../../../shared/holidays';
import { schoolFreeOn } from '../../../shared/schoolFree';
import { MAX_PLANS_PER_MEMBER, cellsFor, kidsAmong, planFor, upcomingPlan, weekLetter } from '../../../shared/timetable';
import type { CalendarEvent, Member, Timetable } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTimetables } from '../../hooks';
import { dayKey, fmt } from '../../lib/date';
import { editTarget } from '../../lib/schoolLink';
import { Face, cssVars } from '../ui';
import { TimetableDayList } from './TimetableDayList';
import { TimetableEditor } from './TimetableEditor';
import { TimetableWeekGrid, type FreeDay } from './TimetableWeekGrid';

/** Was bearbeitet wird: vorhandener Plan, oder neuer (optional als Kopie von `base`, z. B. fuers naechste Schuljahr) */
type Editing = { member: Member; plan?: Timetable; base?: Timetable };
const longDate = (key: string) => fmt(parseISO(key), 'EEEE, d. MMMM yyyy');

/**
 * Stundenplan der Woche (Mo–Fr). Feiertage, Ferien und Termine mit „schulfrei“ werden als „frei“ angezeigt.
 * Pro Person mehrere Plaene mit „gilt ab“ (Einschulung, neues Schuljahr): angezeigt wird der, der in dieser Woche gilt.
 * Nur Personen mit Plan erscheinen; weitere Plaene legt man bei der Person an (Einstellungen → Familie).
 */
export function TimetableView({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { members, filter, canManage, compact, setCal } = useApp();
  const plans = useTimetables();
  const all = plans.data ?? [];
  const withPlan = members.filter((m) => all.some((p) => p.memberId === m.id));
  const [pick, setPick] = useState<string | null>(null);
  const [edit, setEdit] = useState<Editing | null>(null);
  // Aus Einstellungen → Familie: #/school?edit=<Person> oeffnet den Editor – erst wenn die Personen da sind,
  // danach wird die Adresse aufgeraeumt (einmalig; kein Seiteneffekt waehrend des Zeichnens)
  useEffect(() => {
    const target = editTarget(location.hash, members);
    if (target === undefined || !location.hash.includes('?')) return;
    history.replaceState(null, '', '#/school');
    if (target && canManage) setEdit({ member: target });
  }, [members, canManage]);
  // Personen-Filter in der Kopfzeile waehlt das Kind mit
  const child = withPlan.find((m) => m.id === pick) ?? withPlan.find((m) => filter.includes(m.id)) ?? withPlan[0];
  const refDay = dayKey(days.at(-1) ?? new Date()); // Freitag der angezeigten Woche
  const plan = child && planFor(all, child.id, refDay);
  const next = child && upcomingPlan(all, child.id, refDay);
  const room = child && all.filter((p) => p.memberId === child.id).length < MAX_PLANS_PER_MEMBER;

  if (edit) return <TimetableEditor {...edit} onDone={() => setEdit(null)} />;
  if (plans.isPending) return <div className="empty">Lade …</div>;
  if (!child) {
    const kids = kidsAmong(members, dayKey(new Date()));
    return (
      <div className="empty tt-empty">
        <p>
          Noch kein Stundenplan eingetragen.
          {canManage &&
            (kids.length ? ' Für wen?' : ' Stundenpläne gibt es nur für Kinder – zuerst unter Einstellungen → Familie ein Kind anlegen.')}
        </p>
        {canManage && (
          <div className="row">
            {kids.map((m) => (
              <button key={m.id} className="btn ghost" onClick={() => setEdit({ member: m })}>
                <Plus size={20} /> Für {m.name} anlegen
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  const jump = (t: Timetable) => setCal({ anchor: parseISO(t.validFrom!) });
  // A/B-Wochen: die Fächer der angezeigten Woche
  const monday = dayKey(days[0] ?? new Date());
  const letter = plan ? weekLetter(plan, monday) : null;
  const shown = plan && { ...plan, cells: cellsFor(plan, monday) };

  // Frei wegen Feiertag/Ferien (gesetzlicher Feiertag vor Ferien-Name), eigenem Termin mit „schulfrei“ oder weil der Plan erst spaeter gilt
  const free: FreeDay = (d) => {
    if (plan?.validFrom && dayKey(d) < plan.validFrom)
      return { title: 'Noch kein Unterricht', note: `Plan gilt ab ${fmt(parseISO(plan.validFrom), 'd.M.')}` };
    const [hit] = [...holidaysOn(events, dayKey(d)), ...schoolFreeOn(events, dayKey(d), child.id)];
    return hit && { title: hit.title, note: 'schulfrei' };
  };

  return (
    <div className="tt">
      <div className="tt-top">
        {withPlan.length > 1 &&
          withPlan.map((m) => (
            <button key={m.id} className={`chip-btn tt-kid${m.id === child.id ? ' on' : ''}`} onClick={() => setPick(m.id)}>
              <span className="avatar" style={cssVars({ '--s': '26px', '--c': m.color })}>
                <Face member={m} />
              </span>
              {m.name}
            </button>
          ))}
        {withPlan.length === 1 && <b className="tt-name">{compact ? child.name : `Stundenplan von ${child.name}`}</b>}
        {letter && (
          <span className="tt-week" aria-label={`${letter}-Woche`}>
            {letter}-Woche
          </span>
        )}
        {plan?.validFrom && <span className="hint">Gilt seit {fmt(parseISO(plan.validFrom), 'd.M.yyyy')}</span>}
        <span className="grow" />
        {next && plan && (
          <button className="btn ghost sm" onClick={() => jump(next)}>
            <CalendarClock size={16} /> Neuer Plan ab {fmt(parseISO(next.validFrom!), 'd.M.yyyy')}
          </button>
        )}
        {canManage && plan && (
          <button
            className={`btn ghost sm${compact ? ' icon' : ''}`}
            aria-label="Bearbeiten"
            onClick={() => setEdit({ member: child, plan })}
          >
            <Pencil size={16} /> {!compact && 'Bearbeiten'}
          </button>
        )}
        {canManage && plan && !next && room && (
          <button className="btn ghost sm" onClick={() => setEdit({ member: child, base: plan })}>
            <CopyPlus size={16} /> Neuer Plan ab …
          </button>
        )}
      </div>
      {!plan && next ? (
        <div className="empty tt-empty">
          <p>
            Der Stundenplan von {child.name} gilt ab <b>{longDate(next.validFrom!)}</b>.
          </p>
          <div className="row">
            <button className="btn" onClick={() => jump(next)}>
              <CalendarClock size={20} /> Zum Schulstart
            </button>
            {canManage && (
              <button className="btn ghost" onClick={() => setEdit({ member: child, plan: next })}>
                <Pencil size={20} /> Bearbeiten
              </button>
            )}
          </div>
        </div>
      ) : (
        shown &&
        (compact ? (
          <TimetableDayList color={child.color} days={days} plan={shown} free={free} />
        ) : (
          <TimetableWeekGrid color={child.color} days={days} plan={shown} free={free} />
        ))
      )}
    </div>
  );
}
