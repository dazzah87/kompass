import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { searchPlaces, type Geo } from '../../lib/weather';
import { Switch } from '../ui';
import { Card, Seg, SetRow } from './common';
import { HomeSettings } from './HomeSettings';

/** Zusatz, wenn Kompass den Bereich ausgeblendet hat (vier Wochen ungenutzt, shared/featureUse.ts) */
const withHidden = (hint: string, day: string | undefined) =>
  day ? `${hint} · Ausgeblendet am ${Number(day.slice(8))}.${Number(day.slice(5, 7))}., weil ihn vier Wochen niemand benutzt hat` : hint;

/** Reiter „Allgemein“: Familienname; welche Bereiche es gibt (Funktionen); (Uhr, Rueckkehr: Reiter „Anzeige“)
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
      <Card title="Familienname">
        <div className="field"><label htmlFor="fn">Name der Familie (oben im Kalender)</label>
          <input id="fn" key={s.familyName} defaultValue={s.familyName} maxLength={40} onBlur={(e) => e.target.value.trim() && e.target.value !== s.familyName && save.mutate({ familyName: e.target.value })} /></div>
      </Card>

      <Card title="Funktionen" hint="Was es in Kompass gibt. Der Kalender ist immer da. Ausgeschaltetes verschwindet aus der Leiste, die Daten bleiben gespeichert. Was vier Wochen niemand öffnet, schaltet Kompass von selbst aus.">
        <SetRow title="Aufgaben" hint={s.features.chores ? 'Die Tafel mit einer Spalte je Person, dazu „Mein Tag“ für die Kinder' : 'Aus – Aufgaben bleiben gespeichert, ohne Erinnerung; „Mein Tag“ ist mit aus'}><Switch on={s.features.chores} onChange={(v) => save.mutate({ features: { chores: v } })} label="Aufgaben" /></SetRow>
        <SetRow title="Listen" hint={s.features.lists ? 'To-Do und Einkauf – Dinge, die nicht an einer Person hängen' : 'Aus – Einträge bleiben gespeichert, ohne Erinnerung'}><Switch on={s.features.lists} onChange={(v) => save.mutate({ features: { lists: v } })} label="Listen" /></SetRow>
        {s.features.lists && <SetRow title="Einkaufsliste" hint={withHidden("Eigene Liste unter „Listen“ – was schon draufsteht, kommt nicht doppelt drauf", s.autoHidden.shopping)}><Switch on={s.features.shopping} onChange={(v) => save.mutate({ features: { shopping: v } })} label="Einkaufsliste" /></SetRow>}
        <SetRow title="Stundenplan" hint={withHidden("Schulstunden der Kinder als eigener Bereich in der Leiste", s.autoHidden.school)}><Switch on={s.features.school} onChange={(v) => save.mutate({ features: { school: v } })} label="Stundenplan" /></SetRow>
        <SetRow title="Wichtige Nummern" hint={withHidden("Ärzte, Schule & Kita, Notfall – mit Sprechzeiten und Adresse; Eltern pflegen sie direkt dort", s.autoHidden.contacts)}><Switch on={s.features.contacts} onChange={(v) => save.mutate({ features: { contacts: v } })} label="Wichtige Nummern" /></SetRow>
        <SetRow title="Urlaubsansicht" hint={withHidden("Jahr auf einen Blick: Urlaube, Schulferien, Feiertage, Brückentage – zum Planen", s.autoHidden.vacation)}><Switch on={s.features.vacation} onChange={(v) => save.mutate({ features: { vacation: v } })} label="Urlaubsansicht" /></SetRow>
        <SetRow title="Home" hint="Musik (Sonos, Radio) steuern und sehen, wie lange Waschmaschine und Trockner noch laufen"><Switch on={s.features.home} onChange={(v) => save.mutate({ features: { home: v } })} label="Home" /></SetRow>
      </Card>

      {s.features.home && <HomeSettings />}

      <Card title="Wetter">
        <SetRow title="Wetter anzeigen" hint="Oben neben der Uhr – fragt Open-Meteo direkt vom Gerät, ohne Familiendaten"><Switch on={s.features.weather} onChange={(v) => save.mutate({ features: { weather: v } })} label="Wetter anzeigen" /></SetRow>
        {s.features.weather && <>
        <SetRow title="Einheit"><Seg value={s.tempUnit} onChange={(v) => save.mutate({ tempUnit: v })} options={[['c', '°C'], ['f', '°F']]} /></SetRow>
        <p className="u-my-5"><b>{s.location.name}</b> <span className="muted">({s.location.lat.toFixed(2)}, {s.location.lon.toFixed(2)})</span></p>
        <form className="addbar u-mt-0" onSubmit={(e) => { e.preventDefault(); if (q.trim()) places.mutate(); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Anderen Ort suchen …" aria-label="Wetter-Ort suchen" />
          <button className="btn" type="submit">Suchen</button>
        </form>
        {places.isError && <div className="note err">Ortssuche gerade nicht erreichbar. Später noch einmal versuchen.</div>}
        {places.data?.length === 0 && <div className="note">Kein Ort „{q.trim()}“ gefunden. Mit Postleitzahl versuchen?</div>}
        {places.data?.map((g) => (
          <button key={`${g.lat},${g.lon}`} className="list-item u-full u-left" onClick={() => pick(g)}>
            <div className="grow"><b>{g.name}</b><span className="hint">{g.detail}</span></div>
          </button>
        ))}
        </>}
      </Card>
    </>
  );
}
