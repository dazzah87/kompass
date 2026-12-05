// „Mein Tag“: Vorfreude – „noch 5-mal schlafen“ bis Urlaub, Geburtstag oder Ferien. Bis eine Woche als Monde zum Zählen.
import { sleepsLabel, type Countdown } from '../../../shared/countdown';

export function KidCountdown({ list }: { list: Countdown[] }) {
  return (
    <div className="kid-soon" aria-label="Bald">
      {list.map((c) => (
        <div key={c.title + c.day} className={`soon-card${c.sleeps <= 1 ? ' near' : ''}`}>
          <span className="pic" aria-hidden>{c.icon}</span>
          <span className="grow">
            <b>{c.title}</b>
            <span className="when">{sleepsLabel(c.sleeps)}</span>
            {c.sleeps >= 2 && c.sleeps <= 7 && <span className="moons" aria-hidden>{'🌙'.repeat(c.sleeps)}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
