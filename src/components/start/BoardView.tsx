// Startseite als „Tafel“ (iPad mit Kalender), zwei gleich breite Spalten: links Uhr, darunter Wetter, die übrigen Bereiche als je
// eine Zeile (Aufgaben, Listen, Vorfreude …) und die Musik als eigene Karte, rechts die nächsten Tage. Die Termine werden hier einmal geholt.
import type { ReactNode } from 'react';
import { addDays, startOfDay } from 'date-fns';
import { matches, useApp } from '../../ctx';
import { useEvents, useNow } from '../../hooks';
import { BoardAgenda } from './BoardAgenda';
import { BoardClock } from './BoardClock';
import { ShortTiles } from './Tile';
import '../../styles/start-board.css';
import '../../styles/start/clock.css';
import '../../styles/start-board-events.css';
import '../../styles/start-board-days.css';

/** children: die übrigen Bereiche (Kacheln der Startseite) – stehen als Zeilen unter der Startkarte; music: der kleine Player */
export function BoardView({ children, music }: { children: ReactNode; music?: ReactNode }) {
  const { filter } = useApp();
  const now = useNow(60_000);
  const day = startOfDay(now);
  const q = useEvents(day, addDays(day, 9));
  const events = (q.data ?? []).filter((e) => matches(filter, e.memberIds));
  return (
    <div className="bd">
      <div className="bd-side">
        <BoardClock now={now} />
        <section className="bd-card bd-areas" aria-label="Bereiche">
          <ShortTiles.Provider value={true}>{children}</ShortTiles.Provider>
        </section>
        {music && <div className="bd-card bd-music">{music}</div>}
      </div>
      <BoardAgenda events={events} now={now} q={q} onRetry={() => void q.refetch()} />
    </div>
  );
}
