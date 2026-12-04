import { useEffect, useState } from 'react';
import { isSameDay } from 'date-fns';
import { Pencil, Plus } from 'lucide-react';
import { SCHOOL_DAYS, cellKey, subjectColor } from '../../../shared/timetable';
import type { CalendarEvent, Member } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useNow, useTimetables } from '../../hooks';
import { dayKey, fmt } from '../../lib/date';
import { editTarget } from '../../lib/schoolLink';
import { Face, cssVars } from '../ui';
import { TimetableDayList } from './TimetableDayList';
import { TimetableEditor } from './TimetableEditor';

/**
 * Stundenplan der Woche (Mo–Fr). Feiertage und Ferien werden als „frei“ angezeigt.
 * Nur Personen mit Plan erscheinen; weitere Plaene legt man bei der Person an (Einstellungen → Familie).
 */
export function TimetableView({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { members, filter, canManage, compact } = useApp();
  const plans = useTimetables();
  const now = useNow(60_000);
  const withPlan = members.filter((m) => plans.data?.some((p) => p.memberId === m.id));
  const [pick, setPick] = useState<string | null>(null);
  const [edit, setEdit] = useState<Member | null>(null);
  // Aus Einstellungen → Familie: #/school?edit=<Person> oeffnet den Editor – erst wenn die Personen da sind,
  // danach wird die Adresse aufgeraeumt (einmalig; kein Seiteneffekt waehrend des Zeichnens)
  useEffect(() => {
    const target = editTarget(location.hash, members);
    if (target === undefined || !location.hash.includes('?')) return;
    history.replaceState(null, '', '#/school');
    if (target && canManage) setEdit(target);
  }, [members, canManage]);
  // Personen-Filter in der Kopfzeile waehlt das Kind mit
  const child = withPlan.find((m) => m.id === pick) ?? withPlan.find((m) => filter.includes(m.id)) ?? withPlan[0];
  const plan = plans.data?.find((p) => p.memberId === child?.id);

  if (edit) return <TimetableEditor member={edit} plan={plans.data?.find((p) => p.memberId === edit.id)} onDone={() => setEdit(null)} />;
  if (plans.isPending) return <div className="empty">Lade …</div>;
  if (!child || !plan) {
    const kids = members.filter((m) => !withPlan.includes(m));
    return (
      <div className="empty tt-empty">
        <p>Noch kein Stundenplan eingetragen.{canManage && ' Für wen?'}</p>
        {canManage && <div className="row">{kids.map((m) => (
          <button key={m.id} className="btn ghost" onClick={() => setEdit(m)}><Plus size={18} /> Für {m.name} anlegen</button>
        ))}</div>}
      </div>
    );
  }

  // Frei wegen Feiertag/Ferien? (Ende der Ganztags-Eintraege ist exklusiv)
  // Gesetzlicher Feiertag hat Vorrang vor dem Ferien-Namen
  const free = (d: Date) => {
    const on = events.filter((e) => e.origin === 'holiday' && e.start <= dayKey(d) && e.end > dayKey(d));
    return (on.find((e) => e.calendarName !== 'Schulferien') ?? on[0])?.title;
  };

  return (
    <div className="tt">
      <div className="tt-top">
        {withPlan.length > 1 && withPlan.map((m) => (
          <button key={m.id} className={`chip-btn tt-kid${m.id === child.id ? ' on' : ''}`} onClick={() => setPick(m.id)}>
            <span className="avatar" style={cssVars({ '--s': '26px', '--c': m.color })}><Face member={m} /></span>{m.name}
          </button>
        ))}
        {withPlan.length === 1 && <b className="tt-name">Stundenplan von {child.name}</b>}
        <span className="grow" />
        {canManage && <button className="btn ghost sm" onClick={() => setEdit(child)}><Pencil size={15} /> Bearbeiten</button>}
      </div>
      {compact ? <TimetableDayList days={days} plan={plan} free={free} /> : <div className="tt-grid scroll" style={cssVars({ '--rows': String(plan.periods.length) })}>
        <div />
        {days.map((d, j) => <div key={+d} className={`tt-day${isSameDay(d, now) ? ' today' : ''}`} style={{ gridColumn: j + 2 }}>{fmt(d, 'EEEE')}<small>{fmt(d, 'd.M.')}</small></div>)}
        {plan.periods.map((p, i) => (
          <div key={i} className="tt-row">
            <div className="tt-time" style={{ gridRow: i + 2 }}><b>{i + 1}.</b><small>{p.start}–{p.end}</small></div>
            {SCHOOL_DAYS.map((wd, j) => {
              const c = plan.cells[cellKey(wd, i)];
              const off = free(days[j]);
              const at = { gridColumn: j + 2, gridRow: i + 2 };
              if (off && i === 0) return <div key={wd} className="tt-free" style={{ gridColumn: j + 2, gridRow: `2 / span ${plan.periods.length}` }}>{off}<small>schulfrei</small></div>;
              if (off) return null;
              return c
                ? <div key={wd} className="tt-cell" style={{ ...at, ...cssVars({ '--c': subjectColor(c.subject) }) }}><b>{c.subject}</b>{c.room && <small>{c.room}</small>}</div>
                : <div key={wd} className="tt-cell empty-cell" style={at} />;
            })}
          </div>
        ))}
      </div>}
    </div>
  );
}
