// „Mein Tag“: Vorfreude – „noch 5-mal schlafen“ bis Urlaub, Geburtstag, Ferien oder Termin mit „Vorfreude“.
import { sleepsLabel, type Countdown } from '../../../shared/countdown';

export function KidCountdown({ list }: { list: Countdown[] }) {
  return (
    <div className="kid-soon">
      {list.map((c) => (
        <div key={c.title + c.day} className={`soon-card${c.sleeps <= 1 ? ' near' : ''}`}>
          <span className="pic" aria-hidden>
            {c.icon}
          </span>
          <span className="sr-only">{`${c.title}: ${sleepsLabel(c.sleeps)}`}</span>
          <span className="grow" aria-hidden>
            <b>{c.title}</b>
            <span className="when">{sleepsLabel(c.sleeps)}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
