// Rechts neben den Ferien: wie viele Ferientage noch ohne Elternteil sind (je Ferien ein Balken), darunter Brückentage,
// Geburtstage, Urlaube außerhalb der Ferien und – wenn nach Kita gerechnet wird – die kommenden Schulferien als Info – ohne Legende (die Farben erklären die Karten selbst: Personenfarbe, grün = beide, rot gestreift = niemand).
import { Backpack, Cake, Plane } from 'lucide-react';
import type { Member } from '../../../shared/types';
import type { Block, PlanDay } from '../../../shared/vacation';
import type { Care } from '../../../shared/vacationCare';
import type { FeedItem } from '../../../shared/vacationFeed';
import { cssVars } from '../ui';
import { BridgeCard } from './BridgeCard';
import { careLabel } from '../../../shared/vacationFeed';
import { dm, short } from './planParts';

export function PlanSide({ feed, cares, basis, school, days, members, parents }: {
  feed: FeedItem[]; cares: Care[]; basis: 'school' | 'kita'; school: Block[]; days: Map<string, PlanDay>; members: Member[]; parents: Member[];
}) {
  const open = cares.reduce((a, c) => a + c.open, 0);
  const total = cares.reduce((a, c) => a + c.days.length, 0);
  const bridges = feed.flatMap((i) => (i.kind === 'bridge' ? [i.bridge] : []));
  const bdays = feed.flatMap((i) => (i.kind === 'birthday' ? [i] : []));
  const trips = feed.flatMap((i) => (i.kind === 'trip' ? [i.trip] : []));
  const who = (ids: string[]) => (ids.length ? ids.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean).join(', ') : 'Familie');
  const holidays = basis === 'kita' ? school.filter((s) => /ferien$/i.test(s.name)) : [];
  const color = (ids: string[]) => (ids.length === 1 ? members.find((m) => m.id === ids[0])?.color : undefined);
  return (
    <aside className="plan-side">
      {parents.length > 0 && cares.length > 0 && <section className="side-box">
        <h3>Ferienbetreuung</h3>
        <p className="plan-sum"><b>{open}</b> von {total} {basis === 'kita' ? 'Schließtagen' : 'Ferientagen'} noch offen</p>
        {cares.map((c) => ({ c, label: careLabel(c, basis) })).filter((x) => x.label).map(({ c, label }) => (
          <div key={c.from} className="plan-bar">
            <span>{label}</span>
            <i aria-hidden><i style={cssVars({ '--p': `${((c.days.length - c.open) / Math.max(1, c.days.length)) * 100}%` })} /></i>
            <b className={c.open ? 'open' : 'ok'}>{c.open ? `${c.open} offen` : '✓'}</b>
          </div>
        ))}
      </section>}
      {bridges.length > 0 && <section className="side-sec">
        <h3>Brückentage</h3>
        {bridges.map((b) => <BridgeCard key={b.take.join()} b={b} days={days} />)}
      </section>}
      {bdays.length > 0 && <section className="side-sec">
        <h3>Geburtstage</h3>
        {bdays.map((b) => <p key={b.day} className="side-line"><i className="feed-dot bday"><Cake size={16} /></i><span><b>{b.names.join(', ')}</b><br /><small>{short(b.day)}</small></span></p>)}
      </section>}
      {holidays.length > 0 && <section className="side-sec side-school">
        <h3>Schulferien</h3>
        {holidays.map((s) => <p key={s.from} className="side-line"><i className="feed-dot bday"><Backpack size={16} /></i><span><b>{s.name}</b><br /><small>{dm(s.from)}–{dm(s.to)}</small></span></p>)}
      </section>}
      {trips.length > 0 && <section className="side-sec">
        <h3>Weitere Urlaube</h3>
        {trips.map((t) => <p key={t.from + t.title} className="side-line"><i className="feed-dot" style={cssVars({ '--c': color(t.memberIds) })}><Plane size={16} /></i><span><b>{t.title}</b><br /><small>{dm(t.from)}–{dm(t.to)} · {who(t.memberIds)}</small></span></p>)}
      </section>}
    </aside>
  );
}
