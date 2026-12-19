// Kleine Karte im Termin (wie im Apple-Kalender) – bleibt in der App. Ort nachschlagen + Kartenbilder holt der Server
// bei OpenStreetMap (server/geo.ts); hier nur Anzeige. Nicht gefunden, offline oder ausgeschaltet ⇒ keine Karte.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { geocodable, tilesFor } from '../../../shared/geo';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { cssVars } from '../ui';

/** Ausschnitt so breit wie das Fenster maximal; schmaler ⇒ mittig abgeschnitten, der Ort bleibt in der Mitte */
const W = 560;
const H = 170;

/** color = Personenfarbe fuer die Nadel */
export function EventMap({ place, color }: { place: string | undefined; color?: string }) {
  const { settings } = useApp();
  const q = geocodable(place);
  const geo = useQuery({
    queryKey: ['geo', q],
    queryFn: () => api.geo(q!),
    enabled: !!q && settings.calendar.map,
    staleTime: Infinity,
    retry: false,
  });
  const [broken, setBroken] = useState(false);
  const p = geo.data;
  if (!p || p.lat === null || p.lon === null || broken) return null;
  return (
    <div
      className="evmap"
      role="img"
      aria-label={`Karte: ${q}, © OpenStreetMap-Mitwirkende`}
      style={color ? cssVars({ '--c': color }) : undefined}
    >
      <div className="evmap-in" style={{ width: W, height: H, marginLeft: -W / 2 }}>
        {tilesFor({ lat: p.lat, lon: p.lon }, W, H).map((t) => (
          <img
            key={`${t.x}/${t.y}`}
            src={`/api/geo/tile/${t.z}/${t.x}/${t.y}`}
            alt=""
            draggable={false}
            style={{ left: t.left, top: t.top }}
            onError={() => setBroken(true)}
          />
        ))}
      </div>
      <svg className="evmap-pin" viewBox="0 0 24 32" aria-hidden>
        <path d="M12 31s10-11.2 10-19A10 10 0 0 0 2 12c0 7.8 10 19 10 19z" />
        <circle cx="12" cy="12" r="4" />
      </svg>
      {/* Namensnennung ist Pflicht – als Text, ohne Link: niemand soll aus Versehen die App verlassen */}
      <span className="evmap-osm">© OpenStreetMap-Mitwirkende</span>
    </div>
  );
}
