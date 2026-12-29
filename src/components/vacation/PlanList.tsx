// Seite „Planen“: links die Ferien nach Datum (je Monat eine Überschrift) mit Betreuung,
// rechts der Überblick und die kurzen Hinweise – Brückentage, Geburtstage, Urlaube außerhalb der Ferien. Eintragen nur für Eltern.
import type { Member } from '../../../shared/types';
import type { PlanDay } from '../../../shared/vacation';
import type { Care } from '../../../shared/vacationCare';
import type { FeedItem } from '../../../shared/vacationFeed';
import type { AwayTrip } from '../../../shared/vacationAway';
import { AwayCard } from './AwayCard';
import { CareCard } from './CareCard';
import { PlanSide } from './PlanSide';
import { DateCol, MONTHS, type AddFor } from './planParts';

export function PlanList({
  feed,
  cares,
  basis,
  school,
  days,
  members,
  parents,
  business,
  add,
}: {
  feed: FeedItem[];
  cares: Care[];
  basis: 'school' | 'kita';
  /** Schulferien in den Einstellungen eingeschaltet */
  school: boolean;
  days: Map<string, PlanDay>;
  members: Member[];
  parents: Member[];
  business: AwayTrip[];
  add: AddFor;
}) {
  let month = '';
  // aufgeklappt: die nächsten Ferien mit offenen Tagen, die übrigen nur als Kopfzeile
  const first = parents.length ? cares.find((c) => c.open > 0)?.from : cares.find((c) => !c.info)?.from;
  return (
    <div className="plan">
      <div className="plan-feed">
        <p className={cares.length ? 'hint plan-basis' : 'hint u-m-0'}>
          {basis === 'kita'
            ? 'Betreuung nach den Kita-Schließzeiten (ganztägige Termine „Kita geschlossen“). Schulferien stehen zur Übersicht dabei und zählen erst nach der letzten Schließzeit.'
            : 'Betreuung nach den Schulferien. Kind in der Kita? Schließzeiten als ganztägigen Termin „Kita geschlossen“ eintragen – dann zählen diese.'}
        </p>
        {cares.length === 0 && (
          <p className="hint">
            {basis === 'kita'
              ? 'Keine Kita-Schließzeiten in diesem Zeitraum.'
              : school
                ? 'Für diesen Zeitraum liegen Kompass keine Schulferien vor. Das Bundesland steht unter Einstellungen → Kalender.'
                : 'Hier stehen die Schulferien, sobald sie eingeschaltet sind.'}
          </p>
        )}
        {feed.map((it) => {
          if (it.kind !== 'care' && it.kind !== 'away') return null;
          const m = it.day.slice(0, 7);
          const head =
            m !== month ? (
              <h3 className="feed-month">
                {MONTHS[Number(m.slice(5)) - 1]}
                {!month || m.endsWith('-01') ? ` ${m.slice(0, 4)}` : ''}
              </h3>
            ) : null;
          month = m;
          return (
            <section key={it.kind + it.day} className="feed-row-wrap">
              {head}
              <div className="feed-row">
                <DateCol day={it.day} />
                {it.kind === 'away' ? (
                  <AwayCard b={it.away} members={members} />
                ) : (
                  <CareCard
                    c={it.care}
                    basis={it.care.kita ? 'kita' : 'school'}
                    trips={it.trips}
                    business={it.business}
                    days={days}
                    parents={parents}
                    members={members}
                    add={add}
                    initialOpen={it.day === first}
                  />
                )}
              </div>
            </section>
          );
        })}
      </div>
      <PlanSide feed={feed} cares={cares} basis={basis} days={days} members={members} parents={parents} business={business} />
    </div>
  );
}
