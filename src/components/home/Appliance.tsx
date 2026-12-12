// Statuskarte eines Hausgeräts (Home Connect): läuft (Restzeit, Fortschritt, „fertig um“), fertig, aus.
import { Shirt, WashingMachine } from 'lucide-react';

export type ApplianceState =
  | { kind: 'running'; program: string; phase: string; left: number; total: number; end: Date }
  | { kind: 'done'; since: Date }
  | { kind: 'off' };

const hm = (d: Date) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

/** Restzeit kurz: „1 Std. 12 Min.“ bzw. „12 Min.“ */
export function leftText(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} Std.${m ? ` ${m} Min.` : ''}` : `${m} Min.`;
}

export function Appliance({ kind, name, state }: { kind: 'washer' | 'dryer'; name: string; state: ApplianceState }) {
  const Icon = kind === 'washer' ? WashingMachine : Shirt;
  const pct = state.kind === 'running' ? Math.round(100 * (1 - state.left / state.total)) : 0;
  return (
    <article className={`home-app ${state.kind}`} aria-label={name}>
      <span className="home-app-ico" aria-hidden><Icon size={28} /></span>
      <div className="home-app-main">
        <div className="home-app-top">
          <b>{name}</b>
          {state.kind === 'running' && <span className="home-app-prog">{state.program} · {state.phase}</span>}
        </div>
        {state.kind === 'running' && <>
          <div className="home-app-left"><strong>noch {leftText(state.left)}</strong><span>fertig um {hm(state.end)}</span></div>
          <div className="home-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${name}: ${pct} % geschafft`}>
            <span style={{ width: `${pct}%` }} />
          </div>
        </>}
        {state.kind === 'done' && <div className="home-app-left"><strong>Fertig – bitte ausräumen</strong><span>seit {hm(state.since)}</span></div>}
        {state.kind === 'off' && <div className="home-app-left"><span>Aus</span></div>}
      </div>
    </article>
  );
}
