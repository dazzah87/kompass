// Senderlogos (holt der Kompass-Rechner von der Startseite des Senders) und der Schnellstart. Fehlt ein Logo, steht der Kurzname da.
import { useState } from 'react';
import { Radio } from 'lucide-react';
import { STATIONS, type Station, type StationId } from '../../../../shared/addons/music/home';
import { logoUrl } from '../apiHome';
import { imageTint, logoFill, type LogoFill } from '../lib/logoFill';

/** Größe der Senderlogos im Player (wie die kleineren Logos von rbb, damit alle gleich wirken) */
const LOGO_MAX = 200;

/** `onTint`: Farbe des Logos für den Hintergrund der Bühne (Stage.tsx) */

export function Cover({
  s,
  round,
  label,
  onTint,
}: {
  s: Station | undefined;
  round?: boolean;
  label?: string | null;
  onTint?: (c: string | null) => void;
}) {
  const [broken, setBroken] = useState(false);
  const [fill, setFill] = useState<LogoFill | null>(null);
  // Groß im Player: alle Senderlogos gleich groß (LOGO_MAX), ein kleines nicht über seine echte Größe aufblasen
  // (sonst unscharf), mindestens 160 px
  const [natural, setNatural] = useState(0);
  const small = !round && natural > 0 ? { maxWidth: Math.min(LOGO_MAX, Math.max(natural, 160)) } : null;
  return (
    <span
      className={`home-cover${round ? ' round' : ''}${s ? (broken ? ' name' : ' has-logo') : ''}${fill?.square ? ' full' : ''}`}
      style={fill || small ? { ...small, ...(fill ? { background: fill.bg } : null) } : undefined}
      aria-hidden
    >
      {!s ? (
        label ? (
          label.slice(0, 2)
        ) : (
          <Radio size={28} />
        )
      ) : broken ? (
        s.short
      ) : (
        <img
          src={logoUrl(s.id)}
          alt=""
          onLoad={(e) => {
            setFill(logoFill(e.currentTarget));
            onTint?.(imageTint(e.currentTarget));
            setNatural(e.currentTarget.naturalWidth);
          }}
          onError={() => setBroken(true)}
        />
      )}
    </span>
  );
}

/** Schnellstart: die runden Logos, der laufende mit Ring; ohne Plex groß und mit Namen (home-radio.css) */
export function StationPicks({ on, onPick }: { on: StationId | null; onPick: (id: StationId) => void }) {
  return (
    <div className="home-stations" role="group" aria-label="Sender">
      {STATIONS.map((s) => (
        <button
          key={s.id}
          type="button"
          className={`home-station${on === s.id ? ' on' : ''}`}
          onClick={() => onPick(s.id)}
          aria-pressed={on === s.id}
          aria-label={s.name}
        >
          <Cover key={s.id} s={s} round />
          <span className="home-station-name">{s.name}</span>
        </button>
      ))}
    </div>
  );
}
