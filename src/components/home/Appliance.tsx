// Statuskarte eines Hausgeräts (Home Connect): läuft (Restzeit zählt selbst herunter, „fertig um“, Fortschritt), fertig, aus …
import { Shirt, WashingMachine } from 'lucide-react';
import { leftNow, leftText, type Appliance } from '../../../shared/home';

const hm = (ms: number) => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const LABEL = { off: 'Aus', ready: 'Bereit', delayed: 'Startet später', paused: 'Pausiert', action: 'Bitte nachsehen', error: 'Störung – bitte nachsehen' } as const;

export function ApplianceCard({ a, now }: { a: Appliance; now: number }) {
  const Icon = a.kind === 'dryer' ? Shirt : WashingMachine;
  const left = leftNow(a, now);
  const running = (a.state === 'running' || a.state === 'paused') && left !== null;
  const shown = !a.connected ? 'offline' : running ? 'running' : a.state;
  return (
    <article className={`home-app ${shown}`} aria-label={a.name}>
      <span className="home-app-ico" aria-hidden><Icon size={28} /></span>
      <div className="home-app-main">
        <b>{a.name}</b>
        {!a.connected && <div className="home-app-left"><span>Nicht mit dem WLAN verbunden</span></div>}
        {a.connected && running && <>
          <div className="home-app-left"><strong>{a.state === 'paused' ? 'Pausiert' : `noch ${leftText(left)}`}</strong>{a.state === 'running' && <span>fertig um {hm(now + left * 1000)}</span>}</div>
          {a.progress !== null && (
            <div className="home-bar" role="progressbar" aria-valuenow={a.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`${a.name}: ${a.progress} % geschafft`}>
              <span style={{ width: `${a.progress}%` }} />
            </div>
          )}
        </>}
        {a.connected && !running && a.state === 'done' && <div className="home-app-left"><strong>Fertig – bitte ausräumen</strong></div>}
        {a.connected && !running && a.state !== 'done' && <div className="home-app-left"><span>{a.state === 'running' ? 'Läuft' : LABEL[a.state]}</span></div>}
      </div>
    </article>
  );
}
