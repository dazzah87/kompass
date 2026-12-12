// Sender der Vorschau und ihr Logo. Logos liegen nur lokal (public/senderlogos, nicht im Repo) – fehlt eins, steht der Kurzname da.
import { useState } from 'react';
import { Radio } from 'lucide-react';

export const STATIONS = [
  { id: 'info', name: 'rbb24 Inforadio', short: 'Info', show: 'Nachrichten im 20-Minuten-Takt', logo: 'rbbInforadio' },
  { id: 'eins', name: 'radioeins', short: 'eins', show: 'Musik für Erwachsene', logo: 'radioeins' },
  { id: 'jam', name: 'JAM FM', short: 'JAM FM', show: 'Black Music', logo: 'jamfm' },
  { id: 'rs2', name: '94,3 rs2', short: '94,3 rs2', show: 'Hits für Berlin und Brandenburg', logo: 'rs2' },
] as const;
export type Station = (typeof STATIONS)[number];

/** Senderlogo auf weißem Grund; ohne Logo der Kurzname */
export function Cover({ s, round }: { s: Station | undefined; round?: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={`home-cover${round ? ' round' : ''}${s ? ' logo' : ''}`} aria-hidden>
      {!s ? <Radio size={28} /> : broken ? s.short : <img src={`/senderlogos/${s.logo}.png`} alt="" onError={() => setBroken(true)} />}
    </span>
  );
}

/** Schnellstart: nur die runden Logos, der laufende mit Ring */
export function StationPicks({ on, onPick }: { on: Station['id'] | null; onPick: (id: Station['id']) => void }) {
  return (
    <div className="home-stations" role="group" aria-label="Sender">
      {STATIONS.map((s) => (
        <button key={s.id} type="button" className={`home-station${on === s.id ? ' on' : ''}`} onClick={() => onPick(s.id)} aria-pressed={on === s.id} aria-label={s.name}>
          <Cover s={s} round />
        </button>
      ))}
    </div>
  );
}
