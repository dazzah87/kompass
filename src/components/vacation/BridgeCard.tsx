// Brückentag: Kalendervorschau der Woche(n) – Feiertag, Wochenende und der Urlaubstag dazwischen – plus „Eintragen für …“.
import type { Bridge, PlanDay } from '../../../shared/vacation';
import type { Member } from '../../../shared/types';
import { weekRows } from '../../../shared/vacationFeed';
import { n, short, type AddFor, WhoPick } from './planParts';

export function BridgeCard({ b, days, parents, add }: { b: Bridge; days: Map<string, PlanDay>; parents: Member[]; add: AddFor }) {
  const take = new Set(b.take);
  return (
    <article className="feed-card bridge">
      <h4>{b.take.map(short).join(', ')} <small>{b.reason}</small></h4>
      <p className="bridge-gain">{n(b.take.length, 'Urlaubstag', 'Urlaubstage')} ⇒ {b.total} Tage frei{b.inSchoolHolidays ? ' · Kinder haben Ferien' : ''}</p>
      <div className="bridge-body">
        <div className="mini-cal week" aria-hidden>
          {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((w) => <b key={w}>{w}</b>)}
          {weekRows(b.from, b.to, 7).flat().map((d) => {
            const p = days.get(d);
            const cls = d < b.from || d > b.to ? 'out' : take.has(d) ? 'take' : p?.holiday ? 'hol' : 'we';
            return <i key={d} className={cls} title={p?.holiday}>{Number(d.slice(8))}</i>;
          })}
        </div>
        <WhoPick parents={parents} add={add} from={b.take[0]!} to={b.take[b.take.length - 1]!} />
      </div>
    </article>
  );
}
