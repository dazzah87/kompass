// Seite „Planen“: links die Ferien nach Datum (je Monat eine Überschrift) mit Betreuung,
// rechts der Überblick und die kurzen Hinweise – Brückentage, Geburtstage, Urlaube außerhalb der Ferien. Eintragen nur für Eltern.
import type { Member } from '../../../shared/types';
import type { PlanDay } from '../../../shared/vacation';
import type { Care } from '../../../shared/vacationCare';
import type { FeedItem } from '../../../shared/vacationFeed';
import { CareCard } from './CareCard';
import { PlanSide } from './PlanSide';
import { DateCol, MONTHS, type AddFor } from './planParts';

export function PlanList({ feed, cares, days, members, parents, add }: {
  feed: FeedItem[]; cares: Care[]; days: Map<string, PlanDay>; members: Member[]; parents: Member[]; add: AddFor;
}) {
  let month = '';
  // aufgeklappt: die nächsten Ferien mit offenen Tagen, die übrigen nur als Kopfzeile
  const first = parents.length ? cares.find((c) => c.open > 0)?.from : cares[0]?.from;
  return (
    <div className="plan">
      <div className="plan-feed">
        {cares.length === 0 && <p className="hint">Keine Schulferien in diesem Zeitraum – oder Schulferien sind in den Einstellungen aus.</p>}
        {feed.map((it) => {
          if (it.kind !== 'care') return null;
          const m = it.day.slice(0, 7);
          const head = m !== month ? <h3 className="feed-month">{MONTHS[Number(m.slice(5)) - 1]}{!month || m.endsWith('-01') ? ` ${m.slice(0, 4)}` : ''}</h3> : null;
          month = m;
          return (
            <section key={it.day} className="feed-row-wrap">
              {head}
              <div className="feed-row">
                <DateCol day={it.day} />
                <CareCard c={it.care} trips={it.trips} days={days} parents={parents} members={members} add={add} initialOpen={it.day === first} />
              </div>
            </section>
          );
        })}
      </div>
      <PlanSide feed={feed} cares={cares} days={days} members={members} parents={parents} add={add} />
    </div>
  );
}
