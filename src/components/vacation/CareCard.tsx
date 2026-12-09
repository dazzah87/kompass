// Ferienkarte, zugeklappt: Kopf (Name, Datum, offene Tage), Vorschau als Tagesstreifen mit den Urlauben darin,
// die erste Lücke mit „Eintragen für …“. Aufgeklappt: ein kleiner Kalender (Mo–Fr, je Kalenderwoche eine Zeile) – Tage in der Farbe des Elternteils mit Urlaub,
// grün wenn beide frei sind, rot gestreift wenn niemand bei den Kindern ist; rechts die Urlaube darin und jede Lücke mit Vorschlag.
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Care, CareGap } from '../../../shared/vacationCare';
import type { Member } from '../../../shared/types';
import type { PlanDay, Trip } from '../../../shared/vacation';
import { isoWeek, weekRows } from '../../../shared/vacationFeed';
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

/** Vorschau: alle Ferientage Mo–Fr als ein Streifen, Wochen mit Abstand */
function Strip({ c, days, parents }: { c: Care; days: Map<string, PlanDay>; parents: Member[] }) {
  return (
    <div className="care-strip" aria-hidden>
      {weekRows(c.from, c.to, 5).map((row) => (
        <span key={row[0]}>{row.filter((d) => d >= c.from && d <= c.to).map((d) => {
          const x = cellOf(d, c, days, parents);
          return <i key={d} className={x.cls} title={x.title} style={x.c ? cssVars({ '--c': x.c }) : undefined}>{Number(d.slice(8))}</i>;
        })}</span>
      ))}
    </div>
  );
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
      <p><b>{range(g.from, g.to)}</b><br /><span className="muted">{n(g.days, 'Tag', 'Tage')} niemand frei</span></p>
      <WhoPick parents={parents} suggest={g.suggest} add={add} from={g.from} to={g.to} />
    </div>
  );
}

export function CareCard({ c, trips, days, parents, members, add }: { c: Care; trips: Trip[]; days: Map<string, PlanDay>; parents: Member[]; members: Member[]; add: AddFor }) {
  const [open, setOpen] = useState(false);
  const who = (ids: string[]) => (ids.length ? ids.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean).join(', ') : 'Familie');
  const color = (ids: string[]) => (ids.length === 1 ? members.find((m) => m.id === ids[0])?.color : undefined);
  const gaps = parents.length ? c.gaps : [];
  return (
    <article className={`feed-card care${open ? ' open' : ''}`}>
      <header>
        <h3>{c.name} <small>{dm(c.from)}–{dm(c.to)}</small></h3>
        {parents.length > 0 && <span className={`care-badge${c.open ? '' : ' ok'}`}>{c.open ? `${c.open}/${n(c.days.length, 'Tag', 'Tage')} offen` : 'alles betreut ✓'}</span>}
        <button type="button" className="btn ghost sm care-toggle" aria-expanded={open} onClick={() => setOpen(!open)}
          aria-label={`${c.name}: ${open ? 'weniger' : 'Kalender und alle Lücken'} zeigen`}>
          {gaps.length > 1 && !open ? `+${gaps.length - 1} Lücke${gaps.length > 2 ? 'n' : ''}` : open ? 'Weniger' : 'Kalender'}<ChevronDown size={16} />
        </button>
      </header>
      <div className="care-preview">
        {open ? <Cal c={c} days={days} parents={parents} /> : <Strip c={c} days={days} parents={parents} />}
        {trips.length > 0 && (
          <div className="care-trips">
            {trips.map((t) => <span key={t.from + t.title}><i style={cssVars({ '--c': color(t.memberIds) })} />{t.title} · {dm(t.from)}–{dm(t.to)} · {who(t.memberIds)}</span>)}
          </div>
        )}
      </div>
      {(open ? gaps : gaps.slice(0, 1)).map((g) => <Gap key={g.from} g={g} parents={parents} add={add} />)}
      {parents.length > 0 && !gaps.length && <p className="care-done">Jeder Ferientag hat ein Elternteil mit Urlaub.</p>}
    </article>
  );
}
