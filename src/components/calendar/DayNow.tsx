import { isToday } from 'date-fns';
import type { CalendarEvent } from '../../../shared/types';
import { useNow } from '../../hooks';
import { asBar, eventsOn, fmt } from '../../lib/date';
import { allDayOn } from '../../lib/allday';
import { leftText, nowAndNext, progress, soonText } from '../../lib/nowNext';
import { EventCard, NowCard } from './NowCards';
import { AllDayStrip } from './AllDayStrip';
import { useClashes } from './ClashMark';

/** Tag am iPad/Rechner: oben Ganztägiges als Leiste; heute „Jetzt & gleich“ (links was läuft, rechts was heute noch kommt),
 *  an anderen Tagen die Termine dieses Tages als Karten. */
export function DayNow({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const now = useNow(30_000);
  const day = days[0] ?? now;
  const clashes = useClashes(events);
  const strip = <AllDayStrip list={allDayOn(events, day)} />;
  if (!isToday(day)) {
    const list = eventsOn(
      events.filter((e) => !asBar(e)),
      day,
    );
    return (
      <div className="dn dn-other">
        {strip}
        <section aria-label={fmt(day, 'EEEE, d. MMMM')} className="dn-col">
          {list.length ? (
            list.map((e) => <EventCard key={e.id} e={e} clash={clashes.has(e.id)} />)
          ) : (
            <p className="dn-empty">Keine Termine an diesem Tag</p>
          )}
        </section>
      </div>
    );
  }
  const { running, next } = nowAndNext(events, now, 6);
  const [main, ...also] = running;
  return (
    <div className="dn">
      {strip}
      <section aria-label="Jetzt" className="dn-col">
        <h3 className="dn-label now">Jetzt</h3>
        {main ? (
          <NowCard e={main} left={leftText(main, now)} done={progress(main, now)} clash={clashes.has(main.id)} />
        ) : (
          <div className="dn-free">
            <b>Gerade frei</b>
          </div>
        )}
        {also.map((e) => (
          <EventCard key={e.id} e={e} note={leftText(e, now)} clash={clashes.has(e.id)} />
        ))}
      </section>
      <section aria-label="Gleich" className="dn-col">
        <h3 className="dn-label">Gleich</h3>
        {next.length ? (
          next.map((e) => <EventCard key={e.id} e={e} note={soonText(e, now)} clash={clashes.has(e.id)} />)
        ) : (
          <p className="dn-empty">Heute steht nichts mehr an</p>
        )}
      </section>
    </div>
  );
}
