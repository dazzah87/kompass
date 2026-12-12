// Senderlogos (holt der Kompass-Rechner von der Startseite des Senders) und der Schnellstart. Fehlt ein Logo, steht der Kurzname da.
import { useState } from 'react';
import { Radio } from 'lucide-react';
import { STATIONS, type Station, type StationId } from '../../../shared/home';
import { logoUrl } from '../../apiHome';

export function Cover({ s, round, label }: { s: Station | undefined; round?: boolean; label?: string | null }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={`home-cover${round ? ' round' : ''}${s ? ' logo' : ''}`} aria-hidden>
      {!s ? (label ? label.slice(0, 2) : <Radio size={28} />) : broken ? s.short : <img src={logoUrl(s.id)} alt="" onError={() => setBroken(true)} />}
    </span>
  );
}

/** Schnellstart: nur die runden Logos, der laufende mit Ring */
export function StationPicks({ on, onPick }: { on: StationId | null; onPick: (id: StationId) => void }) {
  return (
    <div className="home-stations" role="group" aria-label="Sender">
      {STATIONS.map((s) => (
        <button key={s.id} type="button" className={`home-station${on === s.id ? ' on' : ''}`} onClick={() => onPick(s.id)} aria-pressed={on === s.id} aria-label={s.name}>
          <Cover key={s.id} s={s} round />
        </button>
      ))}
    </div>
  );
}
