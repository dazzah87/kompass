import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { searchPlaces, type Geo } from '../../lib/weather';
import { Switch } from '../ui';
import { Card, Seg, SetRow } from './common';
import { FeatureList } from './FeatureList';
import { CookidooSettings } from '../../addons/cookidoo/CookidooSettings';
import { PlexSettings } from '../../addons/music/ui/PlexSettings';
import { listOn } from '../../../shared/features';

/** Reiter „Funktionen“: welche Bereiche es gibt und ihre Reihenfolge (FeatureList.tsx), dazu das Wetter (Familienname: Reiter „Familie“; Uhr, Rueckkehr: Reiter „Anzeige“)
 *  Wetter: Schalter in der eigenen Karte, Einheit und Ort nur, wenn an.
 *  Jede Aenderung wird sofort gespeichert. */
export function FeaturesSettings() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  const [q, setQ] = useState('');
  const places = useMutation({ meta: { errorShown: true }, mutationFn: () => searchPlaces(q) });
  const pick = (g: Geo) => {
    save.mutate({ location: { name: g.name, lat: g.lat, lon: g.lon } });
    places.reset();
    setQ('');
  };

  return (
    <>
      <FeatureList />

      {listOn(s, 'shopping') && <CookidooSettings />}
      {s.features.home && <PlexSettings />}

      <Card title="Wetter">
        <SetRow title="Wetter anzeigen" hint="Oben neben der Uhr – fragt Open-Meteo direkt vom Gerät, ohne Familiendaten">
          <Switch on={s.features.weather} onChange={(v) => save.mutate({ features: { weather: v } })} label="Wetter anzeigen" />
        </SetRow>
        {s.features.weather && (
          <>
            <SetRow title="Einheit">
              <Seg
                value={s.tempUnit}
                onChange={(v) => save.mutate({ tempUnit: v })}
                options={[
                  ['c', '°C'],
                  ['f', '°F'],
                ]}
              />
            </SetRow>
            <p className="u-my-5">
              <b>{s.location.name}</b>{' '}
              <span className="muted">
                ({s.location.lat.toFixed(2)}, {s.location.lon.toFixed(2)})
              </span>
            </p>
            <form
              className="addbar u-mt-0"
              onSubmit={(e) => {
                e.preventDefault();
                if (q.trim()) places.mutate();
              }}
            >
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Anderen Ort suchen …" aria-label="Wetter-Ort suchen" />
              <button className="btn" type="submit">
                Suchen
              </button>
            </form>
            {places.isError && (
              <div className="note err" role="alert">
                Ortssuche gerade nicht erreichbar. Später noch einmal versuchen.
              </div>
            )}
            {places.data?.length === 0 && <div className="note">Kein Ort „{q.trim()}“ gefunden. Mit Postleitzahl versuchen?</div>}
            {places.data?.map((g) => (
              <button key={`${g.lat},${g.lon}`} className="list-item u-full u-left" onClick={() => pick(g)}>
                <div className="grow">
                  <b>{g.name}</b>
                  <span className="hint">{g.detail}</span>
                </div>
              </button>
            ))}
          </>
        )}
      </Card>
    </>
  );
}
