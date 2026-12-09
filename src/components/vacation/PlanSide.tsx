// Rechts neben den Ferien: wie viele Ferientage noch ohne Elternteil sind (je Ferien ein Balken), darunter Brückentage,
// Geburtstage und Urlaube außerhalb der Ferien, unten die Legende der Farben.
import { Cake, Plane } from 'lucide-react';
import type { Member } from '../../../shared/types';
import type { PlanDay } from '../../../shared/vacation';
import type { Care } from '../../../shared/vacationCare';
import type { FeedItem } from '../../../shared/vacationFeed';
import { cssVars } from '../ui';
import { BridgeCard } from './BridgeCard';
import { dm, short, type AddFor } from './planParts';

export function PlanSide({ feed, cares, days, members, parents, add }: {
  feed: FeedItem[]; cares: Care[]; days: Map<string, PlanDay>; members: Member[]; parents: Member[]; add: AddFor;
}) {
  const open = cares.reduce((a, c) => a + c.open, 0);
  const total = cares.reduce((a, c) => a + c.days.length, 0);
  const bridges = feed.flatMap((i) => (i.kind === 'bridge' ? [i.bridge] : []));
  const bdays = feed.flatMap((i) => (i.kind === 'birthday' ? [i] : []));
  const trips = feed.flatMap((i) => (i.kind === 'trip' ? [i.trip] : []));
  const who = (ids: string[]) => (ids.length ? ids.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean).join(', ') : 'Familie');
  const color = (ids: string[]) => (ids.length === 1 ? members.find((m) => m.id === ids[0])?.color : undefined);
  return (
    <aside className="plan-side">
      {parents.length > 0 && cares.length > 0 && <section className="side-box">
        <h3>Ferienbetreuung</h3>
        <p className="plan-sum"><b>{open}</b> von {total} Ferientagen noch niemand frei</p>
        {cares.map((c) => (
          <div key={c.from} className="plan-bar">
            <span>{c.name.replace(/ferien$/, '')}</span>
            <i aria-hidden><i style={cssVars({ '--p': `${((c.days.length - c.open) / Math.max(1, c.days.length)) * 100}%` })} /></i>
            <b className={c.open ? 'open' : 'ok'}>{c.open ? `${c.open} offen` : '✓'}</b>
          </div>
        ))}
      </section>}
      {bridges.length > 0 && <section className="side-sec">
        <h3>Brückentage</h3>
        {bridges.map((b) => <BridgeCard key={b.take.join()} b={b} days={days} parents={parents} add={add} />)}
      </section>}
      {bdays.length > 0 && <section className="side-sec">
        <h3>Geburtstage</h3>
        {bdays.map((b) => <p key={b.day} className="side-line"><i className="feed-dot bday"><Cake size={16} /></i><span><b>{b.names.join(', ')}</b><br /><small>{short(b.day)}</small></span></p>)}
      </section>}
      {trips.length > 0 && <section className="side-sec">
        <h3>Weitere Urlaube</h3>
        {trips.map((t) => <p key={t.from + t.title} className="side-line"><i className="feed-dot" style={cssVars({ '--c': color(t.memberIds) })}><Plane size={16} /></i><span><b>{t.title}</b><br /><small>{dm(t.from)}–{dm(t.to)} · {who(t.memberIds)}</small></span></p>)}
      </section>}
      <section className="side-sec">
        <h3>Legende</h3>
        <div className="plan-legend">
          {parents.length > 1 && <span><i className="all" />beide frei</span>}
          {parents.map((p) => <span key={p.id}><i className="one" style={cssVars({ '--c': p.color })} />{p.name}</span>)}
          {parents.length > 0 && <span><i className="none" />niemand frei</span>}
          <span><i className="hol" />Feiertag</span>
          {bridges.length > 0 && <span><i className="take" />Brückentag</span>}
        </div>
      </section>
    </aside>
  );
}
