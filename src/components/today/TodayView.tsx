// Startseite (Entwurf „Wohnzimmer“): große Uhr mit Wetter, darunter die Woche der Familie als weiche Karten.
import { useNow } from '../../hooks';
import { BoardTools } from './BoardTools';
import { BoardWeather } from './BoardWeather';
import { NextHoliday } from './NextHoliday';
import { WeekPanel } from './WeekPanel';
import { fmt } from '../../lib/date';
import { getISOWeek } from 'date-fns';
import '../../styles/today.css';

export function TodayView() {
  const now = useNow(1000);
  return (
    <div className="hb">
      <header className="hb-top">
        <div className="hb-clock">
          <time className="hb-time" dateTime={now.toISOString()}>
            {fmt(now, 'HH:mm')}
          </time>
          <p className="hb-date">{fmt(now, 'EEEE, d. MMMM')}</p>
          <p className="hb-sub">
            KW {getISOWeek(now)}
            <NextHoliday now={now} />
          </p>
        </div>
        <div className="hb-right">
          <BoardTools />
          <BoardWeather />
        </div>
      </header>
      <WeekPanel now={now} />
    </div>
  );
}
