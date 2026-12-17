// „ · Nächster Feiertag: 1. Weihnachtstag, Fr. 25. Dez.“ – aus dem Vorrat der nächsten zwei Monate (nur gesetzliche Feiertage).
import { useEventsReserve } from '../../hooks';
import { fmt, parseKey } from '../../lib/date';
import { nextHoliday } from '../../lib/today';

export function NextHoliday({ now }: { now: Date }) {
  const reserve = useEventsReserve();
  const h = nextHoliday(reserve.data ?? [], now);
  return h ? (
    <>
      {' '}
      · Nächster Feiertag: {h.title}, {fmt(parseKey(h.start), 'EEE d. MMM')}
    </>
  ) : null;
}
