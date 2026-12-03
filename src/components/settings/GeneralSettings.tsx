import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CAL_VIEWS } from '../../../shared/settings';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { VIEW_LABEL } from '../../lib/date';
import { searchPlaces, type Geo } from '../../lib/weather';
import { Switch } from '../ui';
import { Card, NumberInput, Seg, SetRow } from './common';

/** Ausfuehrliche Einstellungen (am Rechner/Browser). Jede Aenderung wird sofort gespeichert. */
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
        <SetRow title="Uhr mit Sekunden"><Switch on={s.display.showSeconds} onChange={(v) => save.mutate({ display: { showSeconds: v } })} label="Sekunden" /></SetRow>
        <SetRow title="Zurück zur Startansicht" hint="Minuten ohne Berührung, danach „Kalender, heute“ (0 = nie)">
          <NumberInput value={s.display.idleMinutes} min={0} max={120} label="Minuten" onChange={(v) => save.mutate({ display: { idleMinutes: v } })} />
        </SetRow>
        <SetRow title="Auto-Design: dunkel von … bis … Uhr">
          <NumberInput value={s.autoDark.from} min={0} max={23} label="Von" onChange={(v) => save.mutate({ autoDark: { from: v } })} />
          <NumberInput value={s.autoDark.to} min={0} max={23} label="Bis" onChange={(v) => save.mutate({ autoDark: { to: v } })} />
        </SetRow>
      </Card>

      <Card title="Kalender-Anzeige">
        <SetRow title="Standardansicht"><Seg value={s.calendar.defaultView} onChange={(v) => save.mutate({ calendar: { defaultView: v } })} options={CAL_VIEWS.map((v) => [v, VIEW_LABEL[v]])} /></SetRow>
        <SetRow title="Woche beginnt am"><Seg value={s.calendar.weekStartsOn} onChange={(v) => save.mutate({ calendar: { weekStartsOn: v } })} options={[[1, 'Montag'], [0, 'Sonntag']]} /></SetRow>
        <SetRow title="Sichtbare Uhrzeiten" hint="Termine außerhalb werden am Rand angezeigt">
          <NumberInput value={s.calendar.dayStart} min={0} max={12} label="Von" onChange={(v) => save.mutate({ calendar: { dayStart: v } })} />
          <NumberInput value={s.calendar.dayEnd} min={13} max={24} label="Bis" onChange={(v) => save.mutate({ calendar: { dayEnd: v } })} />
        </SetRow>
        <SetRow title="Kalenderwochen anzeigen"><Switch on={s.calendar.showWeekNumbers} onChange={(v) => save.mutate({ calendar: { showWeekNumbers: v } })} label="KW" /></SetRow>
        <SetRow title="Vergangene Termine abblenden"><Switch on={s.calendar.dimPast} onChange={(v) => save.mutate({ calendar: { dimPast: v } })} label="Abblenden" /></SetRow>
      </Card>

      <Card title="Wetter">
        <SetRow title="Einheit"><Seg value={s.tempUnit} onChange={(v) => save.mutate({ tempUnit: v })} options={[['c', '°C'], ['f', '°F']]} /></SetRow>
        <p style={{ margin: '10px 0' }}><b>{s.location.name}</b> <span className="muted">({s.location.lat.toFixed(2)}, {s.location.lon.toFixed(2)})</span></p>
        <form className="addbar" style={{ marginTop: 0 }} onSubmit={(e) => { e.preventDefault(); if (q.trim()) places.mutate(); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Anderen Ort suchen …" />
          <button className="btn" type="submit">Suchen</button>
        </form>
        {places.isError && <div className="note err">Suche fehlgeschlagen</div>}
        {places.data?.length === 0 && <div className="note">Nichts gefunden</div>}
        {places.data?.map((g) => (
          <button key={`${g.lat},${g.lon}`} className="list-item" style={{ width: '100%', textAlign: 'left' }} onClick={() => pick(g)}>
            <div className="grow"><b>{g.name}</b><span className="hint">{g.detail}</span></div>
          </button>
        ))}
      </Card>

      <Card title="Aufgaben & Funktionen">
        <SetRow title="Erledigte Einmal-Aufgaben behalten" hint="Tage, danach automatisch entfernt. Tägliche/wöchentliche setzen sich selbst zurück.">
          <NumberInput value={s.todos.keepDoneDays} min={0} max={60} label="Tage" onChange={(v) => save.mutate({ todos: { keepDoneDays: v } })} />
        </SetRow>
        <SetRow title="Essensplaner (7 Tage)" hint="Vorbereitet, standardmäßig aus"><Switch on={s.features.mealPlanner} onChange={(v) => save.mutate({ features: { mealPlanner: v } })} label="Essensplaner" /></SetRow>
      </Card>
    </>
  );
}
