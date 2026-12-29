// Ferienkarte: Kopf (Name, Datum, offene Tage); links ein kleiner Kalender (Mo–Fr, je Kalenderwoche eine Zeile) – Tage in der Farbe des Elternteils mit Urlaub,
// grün wenn beide frei sind, rot gestreift wenn niemand bei den Kindern ist; rechts die Urlaube darin, darunter jede Lücke.
import { useState } from 'react';
import { Briefcase, ChevronDown } from 'lucide-react';
import type { AwayTrip } from '../../../shared/vacationAway';
import type { Care, CareGap } from '../../../shared/vacationCare';
import type { Member } from '../../../shared/types';
import type { PlanDay, Trip } from '../../../shared/vacation';
import { careTitle, isoWeek, tripColor, tripWho, weekRows } from '../../../shared/vacationFeed';
import { cssVars } from '../ui';
import { dm, n, range, type AddFor, WhoPick } from './planParts';

type Cell = { cls: string; c?: string; title?: string; /** Farbe eines Elternteils auf Dienstreise */ biz?: string };
function cellOf(d: string, c: Care, days: Map<string, PlanDay>, parents: Member[]): Cell {
  if (days.get(d)?.holiday) return { cls: 'hol', title: days.get(d)!.holiday };
  if (!parents.length) return { cls: 'plain' };
  const free = c.days.find((x) => x.day === d)?.free ?? [];
  const who = parents.filter((p) => free.includes(p.id));
  const away = days.get(d)?.away.find((a) => parents.some((p) => a.memberIds.includes(p.id)));
  const biz = away ? { biz: parents.find((p) => away.memberIds.includes(p.id))!.color, title: away.title } : {};
  return { ...(who.length > 1 ? { cls: 'all' } : who.length ? { cls: 'one', c: who[0]!.color } : { cls: 'none' }), ...biz };
}

function Cal({ c, days, parents }: { c: Care; days: Map<string, PlanDay>; parents: Member[] }) {
  return (
    <div className="mini-cal" aria-hidden>
      <span />
      {['Mo', 'Di', 'Mi', 'Do', 'Fr'].map((w) => (
        <b key={w}>{w}</b>
      ))}
      {weekRows(c.from, c.to, 5).map((row) => [
        <small key={row[0]}>KW {isoWeek(row[0]!)}</small>,
        ...row.map((d) => {
          const num = Number(d.slice(8));
          if (d < c.from || d > c.to) return <i key={d} className="out" />;
          const x = cellOf(d, c, days, parents);
          return (
            <i key={d} className={x.cls} title={x.title} style={x.c ? cssVars({ '--c': x.c }) : undefined}>
              {num}
              {x.biz && (
                <b className="biz" style={cssVars({ '--c': x.biz })}>
                  <Briefcase size={12} strokeWidth={2.6} />
                </b>
              )}
            </i>
          );
        }),
      ])}
    </div>
  );
}

function Gap({ g, parents, add }: { g: CareGap; parents: Member[]; add: AddFor }) {
  const why = g.away.map((a) => `${parents.find((p) => p.id === a.id)?.name ?? ''} auf ${a.title}`.trim()).join(', ');
  return (
    <div className="care-gap">
      <i className="care-warn" aria-hidden>
        !
      </i>
      <p>
        <b>{range(g.from, g.to)}</b> · {n(g.days, 'Tag', 'Tage')} niemand frei
        {why && (
          <>
            <br />
            <span className="care-why">{why}</span>
          </>
        )}
      </p>
      <WhoPick parents={parents} add={add} from={g.from} to={g.to} blocked={g.blocked} />
    </div>
  );
}

/** Zugeklappt nur der Kopf (Name, Datum, offene Tage); aufgeklappt Kalender mit den Urlauben daneben und darunter jede Lücke */
export function CareCard({
  c,
  basis,
  trips,
  business = [],
  days,
  parents,
  members,
  add,
  initialOpen = false,
}: {
  c: Care;
  basis: 'school' | 'kita';
  trips: Trip[];
  business?: AwayTrip[];
  days: Map<string, PlanDay>;
  parents: Member[];
  members: Member[];
  add: AddFor;
  initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const gaps = parents.length ? c.gaps : [];
  // Schulferien während der Kita-Zeit: nur Kopf mit „Kita offen“, nichts zu planen
  if (c.info)
    return (
      <article className="feed-card u-stripe-l care info">
        <header>
          <h3>
            <span title={c.name}>{c.name}</span> <small>{c.from === c.to ? dm(c.from) : `${dm(c.from)}–${dm(c.to)}`}</small>
          </h3>
          <span className="care-badge info">Kita offen</span>
        </header>
      </article>
    );
  return (
    <article className={`feed-card u-stripe-l care${open ? ' open' : ''}`}>
      <header>
        <h3>
          <span title={c.name}>{careTitle(c, basis)}</span> <small>{c.from === c.to ? dm(c.from) : `${dm(c.from)}–${dm(c.to)}`}</small>
        </h3>
        {parents.length > 0 && (
          <span className={`care-badge${c.open ? '' : ' ok'}`}>
            {c.open ? `${c.open}/${n(c.days.length, 'Tag', 'Tage')} offen` : 'alles betreut ✓'}
          </span>
        )}
        <button
          type="button"
          className="btn ghost sm care-toggle press"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          aria-label={`${c.name} ${open ? 'zuklappen' : 'aufklappen'}`}
        >
          <ChevronDown size={24} strokeWidth={2.5} />
        </button>
      </header>
      {open && (
        <>
          <div className="care-body">
            <Cal c={c} days={days} parents={parents} />
            {trips.length + business.length > 0 && (
              <div className="care-trips">
                {trips.map((t) => (
                  <span key={t.from + t.title}>
                    <i style={cssVars({ '--c': tripColor(members, t.memberIds) })} />
                    {tripWho(members, t.memberIds)} ({dm(t.from)}–{dm(t.to)})
                  </span>
                ))}
                {business.map((t) => (
                  <span key={'b' + t.from + t.title}>
                    <i className="biz" style={cssVars({ '--c': tripColor(members, t.memberIds) })}>
                      <Briefcase size={12} strokeWidth={2.6} />
                    </i>
                    {tripWho(members, t.memberIds)} · {t.title} ({t.from === t.to ? dm(t.from) : `${dm(t.from)}–${dm(t.to)}`})
                  </span>
                ))}
              </div>
            )}
          </div>
          {gaps.map((g) => (
            <Gap key={g.from} g={g} parents={parents} add={add} />
          ))}
          {parents.length > 0 && !gaps.length && <p className="care-done">Jeder Ferientag hat ein Elternteil mit Urlaub.</p>}
        </>
      )}
    </article>
  );
}
