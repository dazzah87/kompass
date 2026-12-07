// „Mein Tag“: Vorfreude – „noch 5-mal schlafen“ bis Urlaub, Geburtstag, Ferien oder Termin mit „Vorfreude“. Bis zwei Wochen als Monde zum Zählen.
import { MOONS_UP_TO, sleepsLabel, type Countdown } from '../../../shared/countdown';

export function KidCountdown({ list }: { list: Countdown[] }) {
  return (
    <div className="kid-soon">
      {list.map((c) => (
        <div key={c.title + c.day} className={`soon-card${c.sleeps <= 1 ? ' near' : ''}`}>
          <span className="pic" aria-hidden>{c.icon}</span>
          <span className="sr-only">{`${c.title}: ${sleepsLabel(c.sleeps)}`}</span>
          <span className="grow" aria-hidden>
            <b>{c.title}</b>
            <span className="when">{sleepsLabel(c.sleeps)}</span>
            {c.sleeps >= 2 && c.sleeps <= MOONS_UP_TO && <span className="moons" aria-hidden>{'🌙'.repeat(c.sleeps)}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
