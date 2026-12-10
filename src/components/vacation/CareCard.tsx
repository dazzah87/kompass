// Ferienkarte: Kopf (Name, Datum, offene Tage); links ein kleiner Kalender (Mo–Fr, je Kalenderwoche eine Zeile) – Tage in der Farbe des Elternteils mit Urlaub,
// grün wenn beide frei sind, rot gestreift wenn niemand bei den Kindern ist; rechts die Urlaube darin, darunter jede Lücke mit Vorschlag.
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Care, CareGap } from '../../../shared/vacationCare';
import type { Member } from '../../../shared/types';
import type { PlanDay, Trip } from '../../../shared/vacation';
import { careTitle, isoWeek, weekRows } from '../../../shared/vacationFeed';
import { cssVars } from '../ui';
import { dm, n, range, type AddFor, WhoPick } from './planParts';

type Cell = { cls: string; c?: string; title?: string };
function cellOf(d: string, c: Care, days: Map<string, PlanDay>, parents: Member[]): Cell {
  if (days.get(d)?.holiday) return { cls: 'hol', title: days.get(d)!.holiday };
  if (!parents.length) return { cls: 'plain' };
  const free = c.days.find((x) => x.day === d)?.free ?? [];
  const who = parents.filter((p) => free.includes(p.id));
  return who.length > 1 ? { cls: 'all' } : who.length ? { cls: 'one', c: who[0]!.color } : { cls: 'none' };
}

function Cal({ c, days, parents }: { c: Care; days: Map<string, PlanDay>; parents: Member[] }) {
  return (
    <div className="mini-cal" aria-hidden>
      <span />{['Mo', 'Di', 'Mi', 'Do', 'Fr'].map((w) => <b key={w}>{w}</b>)}
      {weekRows(c.from, c.to, 5).map((row) => [
        <small key={row[0]}>KW {isoWeek(row[0]!)}</small>,
        ...row.map((d) => {
          const num = Number(d.slice(8));
          if (d < c.from || d > c.to) return <i key={d} className="out" />;
          const x = cellOf(d, c, days, parents);
          return <i key={d} className={x.cls} title={x.title} style={x.c ? cssVars({ '--c': x.c }) : undefined}>{num}</i>;
        }),
      ])}
    </div>
  );
}

function Gap({ g, parents, add }: { g: CareGap; parents: Member[]; add: AddFor }) {
  return (
    <div className="care-gap">
      <i className="care-warn" aria-hidden>!</i>
      <p><b>{range(g.from, g.to)}</b> · {n(g.days, 'Tag', 'Tage')} niemand frei
        {g.suggest && <><br /><span className="muted">Vorschlag: {parents.find((p) => p.id === g.suggest)?.name}</span></>}</p>
      <WhoPick parents={parents} add={add} from={g.from} to={g.to} />
    </div>
  );
}

/** Zugeklappt nur der Kopf (Name, Datum, offene Tage); aufgeklappt Kalender mit den Urlauben daneben und darunter jede Lücke */
export function CareCard({ c, basis, trips, days, parents, members, add, initialOpen = false }: {
  c: Care; basis: 'school' | 'kita'; trips: Trip[]; days: Map<string, PlanDay>; parents: Member[]; members: Member[]; add: AddFor; initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const who = (ids: string[]) => (ids.length ? ids.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean).join(', ') : 'Familie');
  const color = (ids: string[]) => (ids.length === 1 ? members.find((m) => m.id === ids[0])?.color : undefined);
  const gaps = parents.length ? c.gaps : [];
  return (
    <article className={`feed-card care${open ? ' open' : ''}`}>
      <header>
        <h3><span title={c.name}>{careTitle(c, basis)}</span> <small>{c.from === c.to ? dm(c.from) : `${dm(c.from)}–${dm(c.to)}`}</small></h3>
        {parents.length > 0 && <span className={`care-badge${c.open ? '' : ' ok'}`}>{c.open ? `${c.open}/${n(c.days.length, 'Tag', 'Tage')} offen` : 'alles betreut ✓'}</span>}
        <button type="button" className="btn ghost sm care-toggle press" aria-expanded={open} onClick={() => setOpen(!open)} aria-label={`${c.name} ${open ? 'zuklappen' : 'aufklappen'}`}>
          <ChevronDown size={24} strokeWidth={2.5} />
        </button>
      </header>
      {open && <>
        <div className="care-body">
          <Cal c={c} days={days} parents={parents} />
          {trips.length > 0 && (
            <div className="care-trips">
              {trips.map((t) => <span key={t.from + t.title}><i style={cssVars({ '--c': color(t.memberIds) })} />{who(t.memberIds)} ({dm(t.from)}–{dm(t.to)})</span>)}
            </div>
          )}
        </div>
        {gaps.map((g) => <Gap key={g.from} g={g} parents={parents} add={add} />)}
        {parents.length > 0 && !gaps.length && <p className="care-done">Jeder Ferientag hat ein Elternteil mit Urlaub.</p>}
      </>}
    </article>
  );
}
