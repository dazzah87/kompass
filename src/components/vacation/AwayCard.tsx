// „Beide unterwegs“: alle Eltern gleichzeitig auf Dienstreise – auch wenn Kita oder Schule offen sind, braucht das Kind
// jemanden, der bringt, abholt und abends da ist. Je Elternteil die Reise mit Datum.
import { Briefcase } from 'lucide-react';
import type { Member } from '../../../shared/types';
import type { BothAway } from '../../../shared/vacationAway';
import { tripColor, tripWho } from '../../../shared/vacationFeed';
import { cssVars } from '../ui';
import { dm, n, range } from './planParts';

export function AwayCard({ b, members }: { b: BothAway; members: Member[] }) {
  return (
    <article className="feed-card u-stripe-l care away open">
      <header>
        <h3>
          <span>Beide unterwegs</span> <small>{b.from === b.to ? dm(b.from) : `${dm(b.from)}–${dm(b.to)}`}</small>
        </h3>
        <span className="care-badge">{n(b.days, 'Tag', 'Tage')} ohne Eltern</span>
      </header>
      <div className="away-body">
        {b.trips.map((t) => (
          <p key={t.from + t.title + t.memberIds.join()} className="away-line">
            <i className="feed-dot biz" style={cssVars({ '--c': tripColor(members, t.memberIds) })}>
              <Briefcase size={16} />
            </i>
            <b>{tripWho(members, t.memberIds)}</b>{' '}
            <span>
              {t.title} · {range(t.from, t.to)}
            </span>
          </p>
        ))}
        <p className="hint">Wer bringt das Kind hin, holt es ab und ist abends da?</p>
      </div>
    </article>
  );
}
