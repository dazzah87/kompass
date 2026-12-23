// Rechts neben den Ferien: Urlaubstage je Person (LeaveCard), wie viele Ferientage noch ohne Elternteil sind (je Ferien ein Balken), darunter Brückentage,
// Geburtstage und Urlaube außerhalb der Ferien – ohne Legende (die Farben erklären die Karten selbst: Personenfarbe, grün = beide, rot gestreift = niemand).
import { Briefcase, Cake, Plane } from 'lucide-react';
import type { AwayTrip } from '../../../shared/vacationAway';
import type { Member } from '../../../shared/types';
import type { PlanDay } from '../../../shared/vacation';
import type { Care } from '../../../shared/vacationCare';
import type { FeedItem } from '../../../shared/vacationFeed';
import { cssVars } from '../ui';
import { LeaveCard } from './LeaveCard';
import { BridgeCard } from './BridgeCard';
import { careLabel, tripColor, tripWho } from '../../../shared/vacationFeed';
import { dm, short } from './planParts';

/** Kalenderjahre, die der sichtbare Zeitraum berührt */
const planYears = (days: Map<string, PlanDay>) => [...new Set([...days.keys()].map((d) => Number(d.slice(0, 4))))];

export function PlanSide({
  feed,
  cares: all,
  basis,
  days,
  members,
  parents,
  business,
}: {
  feed: FeedItem[];
  cares: Care[];
  basis: 'school' | 'kita';
  days: Map<string, PlanDay>;
  members: Member[];
  parents: Member[];
  business: AwayTrip[];
}) {
  const cares = all.filter((c) => !c.info); // Schulferien während der Kita-Zeit zählen nicht
  const open = cares.reduce((a, c) => a + c.open, 0);
  const total = cares.reduce((a, c) => a + c.days.length, 0);
  const bridges = feed.flatMap((i) => (i.kind === 'bridge' ? [i.bridge] : []));
  const bdays = feed.flatMap((i) => (i.kind === 'birthday' ? [i] : []));
  const trips = feed.flatMap((i) => (i.kind === 'trip' ? [i.trip] : []));
  const mixed = cares.some((c) => c.kita) && cares.some((c) => !c.kita);
  return (
    <aside className="plan-side">
      <LeaveCard years={planYears(days)} people={parents} />
      {parents.length > 0 && cares.length > 0 && (
        <section className="side-box">
          <h3>Ferienbetreuung</h3>
          <p className="plan-sum">
            <b>{open}</b> von {total} {mixed ? 'Tagen' : basis === 'kita' ? 'Schließtagen' : 'Ferientagen'} noch offen
          </p>
          {cares
            .map((c) => ({ c, label: careLabel(c, c.kita ? 'kita' : 'school') }))
            .filter((x) => x.label)
            .map(({ c, label }) => (
              <div key={c.from} className="plan-bar">
                <span>{label}</span>
                <i aria-hidden>
                  <i style={cssVars({ '--p': `${((c.days.length - c.open) / Math.max(1, c.days.length)) * 100}%` })} />
                </i>
                <b className={c.open ? 'open' : 'ok'}>{c.open ? `${c.open} offen` : '✓'}</b>
              </div>
            ))}
        </section>
      )}
      {business.length > 0 && (
        <section className="side-sec">
          <h3>Unterwegs</h3>
          {business.map((t) => (
            <p key={t.from + t.title} className="side-line">
              <i className="feed-dot biz" style={cssVars({ '--c': tripColor(members, t.memberIds) })}>
                <Briefcase size={16} />
              </i>
              <span>
                <b>{t.title}</b>
                <br />
                <small>{t.from === t.to ? dm(t.from) : `${dm(t.from)}–${dm(t.to)}`}</small>
              </span>
            </p>
          ))}
        </section>
      )}
      {bridges.length > 0 && (
        <section className="side-sec">
          <h3>Brückentage</h3>
          {bridges.map((b) => (
            <BridgeCard key={b.take.join()} b={b} days={days} />
          ))}
        </section>
      )}
      {bdays.length > 0 && (
        <section className="side-sec">
          <h3>Geburtstage</h3>
          {bdays.map((b) => (
            <p key={b.day} className="side-line">
              <i className="feed-dot bday">
                <Cake size={16} />
              </i>
              <span>
                <b>{b.names.join(', ')}</b>
                <br />
                <small>{short(b.day)}</small>
              </span>
            </p>
          ))}
        </section>
      )}
      {trips.length > 0 && (
        <section className="side-sec">
          <h3>Weitere Urlaube</h3>
          {trips.map((t) => (
            <p key={t.from + t.title} className="side-line">
              <i className="feed-dot" style={cssVars({ '--c': tripColor(members, t.memberIds) })}>
                <Plane size={16} />
              </i>
              <span>
                <b>{t.title}</b>
                <br />
                <small>
                  {dm(t.from)}–{dm(t.to)} · {tripWho(members, t.memberIds)}
                </small>
              </span>
            </p>
          ))}
        </section>
      )}
    </aside>
  );
}
