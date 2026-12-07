import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { searchPlaces, type Geo } from '../../lib/weather';
import { Switch } from '../ui';
import { Card, NumberInput, Seg, SetRow } from './common';

/** Reiter „Allgemein“: Familienname, Uhr, Rueckkehr zur Startansicht; welche Bereiche es gibt (Funktionen);
 *  Wetter: Schalter in der eigenen Karte, Einheit und Ort nur, wenn an.
 *  Jede Aenderung wird sofort gespeichert. */
export function GeneralSettings() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  const [q, setQ] = useState('');
  const places = useMutation({ mutationFn: () => searchPlaces(q) });
  const pick = (g: Geo) => { save.mutate({ location: { name: g.name, lat: g.lat, lon: g.lon } }); places.reset(); setQ(''); };

  return (
    <>
      <Card title="Allgemein">
        <div className="field"><label htmlFor="fn">Name der Familie (oben im Kalender)</label>
          <input id="fn" key={s.familyName} defaultValue={s.familyName} maxLength={40} onBlur={(e) => e.target.value.trim() && e.target.value !== s.familyName && save.mutate({ familyName: e.target.value })} /></div>
        <SetRow title="Uhr mit Sekunden"><Switch on={s.display.showSeconds} onChange={(v) => save.mutate({ display: { showSeconds: v } })} label="Uhr mit Sekunden" /></SetRow>
        <SetRow title="Zurück zur Startansicht" hint="Minuten ohne Berührung, danach „Kalender, heute“ (0 = nie)">
          <NumberInput value={s.display.idleMinutes} min={0} max={120} label="Minuten" onChange={(v) => save.mutate({ display: { idleMinutes: v } })} />
        </SetRow>
      </Card>

      <Card title="Funktionen" hint="Was es in Kompass gibt. Ausgeschaltetes verschwindet aus der Leiste, die Daten bleiben gespeichert.">
        <SetRow title="Einkaufsliste" hint="Eigene Liste unter „Listen“ – was schon draufsteht, kommt nicht doppelt drauf"><Switch on={s.features.shopping} onChange={(v) => save.mutate({ features: { shopping: v } })} label="Einkaufsliste" /></SetRow>
        <SetRow title="Essensplaner" hint="Wochenplan fürs Essen"><Switch on={s.features.mealPlanner} onChange={(v) => save.mutate({ features: { mealPlanner: v } })} label="Essensplaner" /></SetRow>
        <SetRow title="Stundenplan" hint="Schulstunden der Kinder als eigener Bereich in der Leiste"><Switch on={s.features.school} onChange={(v) => save.mutate({ features: { school: v } })} label="Stundenplan" /></SetRow>
        <SetRow title="Wichtige Nummern" hint="Ärzte, Schule & Kita, Notfall – mit Sprechzeiten und Adresse; Eltern pflegen sie direkt dort"><Switch on={s.features.contacts} onChange={(v) => save.mutate({ features: { contacts: v } })} label="Wichtige Nummern" /></SetRow>
        <SetRow title="Urlaubsansicht" hint="Jahr auf einen Blick: Urlaube, Schulferien, Feiertage, Brückentage – zum Planen"><Switch on={s.features.vacation} onChange={(v) => save.mutate({ features: { vacation: v } })} label="Urlaubsansicht" /></SetRow>
      </Card>

      <Card title="Wetter">
        <SetRow title="Wetter anzeigen" hint="Oben neben der Uhr – fragt Open-Meteo direkt vom Gerät, ohne Familiendaten"><Switch on={s.features.weather} onChange={(v) => save.mutate({ features: { weather: v } })} label="Wetter anzeigen" /></SetRow>
        {s.features.weather && <>
        <SetRow title="Einheit"><Seg value={s.tempUnit} onChange={(v) => save.mutate({ tempUnit: v })} options={[['c', '°C'], ['f', '°F']]} /></SetRow>
        <p style={{ margin: '10px 0' }}><b>{s.location.name}</b> <span className="muted">({s.location.lat.toFixed(2)}, {s.location.lon.toFixed(2)})</span></p>
        <form className="addbar" style={{ marginTop: 0 }} onSubmit={(e) => { e.preventDefault(); if (q.trim()) places.mutate(); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Anderen Ort suchen …" aria-label="Wetter-Ort suchen" />
          <button className="btn" type="submit">Suchen</button>
        </form>
        {places.isError && <div className="note err">Ortssuche gerade nicht erreichbar. Später noch einmal versuchen.</div>}
        {places.data?.length === 0 && <div className="note">Kein Ort „{q.trim()}“ gefunden. Mit Postleitzahl versuchen?</div>}
        {places.data?.map((g) => (
          <button key={`${g.lat},${g.lon}`} className="list-item" style={{ width: '100%', textAlign: 'left' }} onClick={() => pick(g)}>
            <div className="grow"><b>{g.name}</b><span className="hint">{g.detail}</span></div>
          </button>
        ))}
        </>}
      </Card>
    </>
  );
}
