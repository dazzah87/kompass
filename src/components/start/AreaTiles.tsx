// Kacheln der übrigen Bereiche: je eine kurze Zusammenfassung, Antippen des Kopfes öffnet den Bereich.
import { useMemo, type ReactNode } from 'react';
import { addDays } from 'date-fns';
import { Users } from 'lucide-react';
import { countdowns } from '../../../shared/countdown';
import { countsAsOpen } from '../../../shared/contactFilter';
import { openStatus, statusText } from '../../../shared/contactHours';
import { freeByEvents } from '../../../shared/kidday';
import { routineDue } from '../../../shared/routines';
import { isSchoolDay } from '../../../shared/todos';
import { useApp } from '../../ctx';
import { useEventsReserve, useNow, useRoutineClock, useTimetables, useTodos } from '../../hooks';
import { useContacts } from '../../hooks/family';
import { dayKey, memberOf } from '../../lib/date';
import { focusWhenReady } from '../../lib/focus';
import { awayOnly, openByPerson, openOf, openToday, schoolGroups, schoolRows, schoolShort } from '../../lib/start';
import { plainTitle } from '../../lib/titles';
import { NAV_ENTRY } from '../nav';
import { Face, cssVars } from '../ui';
import { Tile } from './Tile';

/** Zeile, die direkt an ihre Stelle im Bereich springt (eine Liste, die Spalte einer Person) */
function Jump({ to, spot, label, children }: { to: 'lists' | 'chores'; spot: string; label: string; children: ReactNode }) {
  const { go } = useApp();
  return (
    <button
      type="button"
      className="st-line st-jump press"
      aria-label={label}
      onClick={() => {
        go(to);
        focusWhenReady(spot);
      }}
    >
      {children}
    </button>
  );
}

function Person({ id, text, jump }: { id: string; text: string; jump?: boolean }) {
  const { members } = useApp();
  const m = memberOf(members, id);
  const inner = (
    <>
      <span className="avatar" style={cssVars({ '--s': '28px', '--c': m?.color })}>
        {m ? <Face member={m} /> : <Users size={16} aria-hidden />}
      </span>
      <b>{m?.name ?? 'Alle'}</b>
      <span className="st-val">{text}</span>
    </>
  );
  return jump ? (
    <Jump to="chores" spot={`who-${id || 'family'}`} label={`Aufgaben ${m ? `von ${m.name}` : 'für alle'}: ${text}`}>
      {inner}
    </Jump>
  ) : (
    <div className="st-line">{inner}</div>
  );
}

/** Kurzfassung mit Gesichtern: wer gemeint ist, sieht man auch ohne Lesen */
function Who({ list, label }: { list: { ids: string[]; text: string }[]; label?: string }) {
  const { members } = useApp();
  return (
    <span className="st-who">
      {list.map(({ ids, text }) => (
        <span key={ids.join()} className="st-one">
          {ids.map((id) => {
            const m = memberOf(members, id);
            return (
              <span
                key={id}
                className="avatar"
                role="img"
                aria-label={m?.name ?? 'Alle'}
                style={cssVars({ '--s': '28px', '--c': m?.color })}
              >
                {m ? <Face member={m} /> : <Users size={16} aria-hidden />}
              </span>
            );
          })}{' '}
          {text}
        </span>
      ))}
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

export function ChoresTile() {
  const { members, settings } = useApp();
  const q = useTodos();
  const events = useEventsReserve().data ?? []; // Feiertage, Ferien, „schulfrei“ für Aufgaben an Schultagen
  // jede Minute: Routinen zählen nur in ihrem Zeitfenster (wie in den Aufgaben-Spalten und „Mein Tag“)
  const { now, time } = useRoutineClock(settings.todos.routines);
  const today = dayKey(now);
  const todos = openToday(q.data ?? [], today, {
    schoolDay: (id) => isSchoolDay(today, freeByEvents(events, id)),
    due: (t) => routineDue(t, settings.todos.routines, time),
    family: settings.todos.familyColumn,
  });
  const rows = openByPerson(
    todos,
    members.map((m) => m.id),
  );
  return (
    <Tile
      item={NAV_ENTRY.chores}
      q={q}
      line={<Who list={rows.map((r) => ({ ids: [r.id], text: String(r.open) }))} label="offen" />}
      idle={rows.length ? undefined : 'alles erledigt'}
    >
      {rows.map((r) => (
        <Person key={r.id} id={r.id} text={`${r.open} offen`} jump />
      ))}
    </Tile>
  );
}

export function ListsTile() {
  const { settings } = useApp();
  const q = useTodos();
  const todos = q.data ?? [];
  const lists = [
    { name: 'To-Do', list: 'todo', ...openOf(todos, 'todo') },
    ...(settings.features.shopping ? [{ name: 'Einkauf', list: 'shopping', ...openOf(todos, 'shopping') }] : []),
  ];
  return (
    <Tile item={NAV_ENTRY.lists} q={q} line={lists.map((l) => `${l.count} ${l.name}`).join(' · ')}>
      {lists.map((l) => (
        <div key={l.name} className="st-list">
          <Jump to="lists" spot={`list-${l.list}`} label={`${l.name}: ${l.count ? `${l.count} offen` : 'leer'}`}>
            <b>{l.name}</b>
            <span className="st-val">{l.count ? `${l.count} offen` : 'leer'}</span>
          </Jump>
        </div>
      ))}
    </Tile>
  );
}

export function SchoolTile() {
  const now = useNow(60_000);
  const q = useTimetables();
  const events = useEventsReserve().data ?? []; // Feiertage, Ferien, „schulfrei“: dann „frei“ statt des Stundenplans
  const plans = q.data ?? [];
  const next = addDays(now, 1);
  const today = schoolRows(plans, events, now, dayKey(now));
  const tomorrow = schoolRows(plans, events, next, dayKey(next));
  const kids = [...new Set(plans.map((p) => p.memberId))];
  const rows = kids.map((id) => {
    const of = (list: typeof today) => list.find((r) => r.memberIds.includes(id));
    const row = of(today);
    const short = schoolShort(row, of(tomorrow), now);
    // nach Schulschluss zählt nur noch morgen: die Stundenzahl von heute stünde sonst neben der Zeit von morgen
    const running = row && Date.parse(row.end) > +now;
    return { id, text: running ? `${row.count} Std. · ${short}` : row ? short : 'heute frei', short };
  });
  return (
    <Tile item={NAV_ENTRY.school} q={q} line={<Who list={schoolGroups(rows)} />} idle={rows.length ? undefined : 'noch kein Stundenplan'}>
      {rows.map((r) => (
        <Person key={r.id} id={r.id} text={r.text} />
      ))}
    </Tile>
  );
}

export function VacationTile() {
  const { me } = useApp();
  const now = useNow(60_000);
  const q = useEventsReserve();
  const events = q.data;
  const today = dayKey(now);
  const list = useMemo(() => awayOnly(countdowns(events ?? [], me.memberId, today, 9, 60)).slice(0, 2), [events, me.memberId, today]);
  const when = (n: number) => (n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`);
  return (
    <Tile
      item={NAV_ENTRY.vacation}
      q={q}
      line={
        list[0] && (
          <span className="st-split">
            <span>{plainTitle(list[0].title)}</span> <span>{when(list[0].sleeps)}</span>
          </span>
        )
      }
      idle={list.length ? undefined : 'nichts geplant'}
    >
      {list.map((c) => (
        <div key={c.title + c.day} className="st-line">
          <b>{plainTitle(c.title)}</b>
          <span className="st-val">{when(c.sleeps)}</span>
        </div>
      ))}
    </Tile>
  );
}

export function ContactsTile() {
  const now = useNow(60_000);
  const q = useContacts();
  const contacts = q.data ?? [];
  // nur, wer heute noch offen hat: jetzt offen zuerst, dann „ab …“; Notrufe sind immer erreichbar und stehen in Lokales
  const list = contacts
    .filter((c) => c.kind !== 'emergency')
    .map((c) => ({ c, s: openStatus(c.openHours, now) }))
    .flatMap(({ c, s }) => (s && s.kind !== 'closed' ? [{ c, s }] : []))
    .sort((a, b) => (a.s.kind === 'open' ? 0 : 1) - (b.s.kind === 'open' ? 0 : 1))
    .slice(0, 3);
  return (
    <Tile
      item={NAV_ENTRY.contacts}
      q={q}
      line={`${contacts.filter((c) => countsAsOpen(c, now)).length} jetzt offen`}
      idle={list.length ? undefined : contacts.length ? 'nichts mehr offen' : 'noch keine Nummern'}
    >
      {list.map(({ c, s }) => (
        <div key={c.id} className="st-line">
          <b>{c.name}</b>
          <span className={`st-val${s.kind === 'open' ? ' ok' : ''}`}>{statusText(s)}</span>
        </div>
      ))}
    </Tile>
  );
}
