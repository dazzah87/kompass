// Reiter „Kalender“: wie der Kalender fuer alle aussieht + Feiertage und Schulferien.
import { CAL_VIEWS } from '../../../shared/settings';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { VIEW_LABEL } from '../../lib/date';
import { Switch } from '../ui';
import { Card, HourRange, Seg, SetRow } from './common';
import { HolidaySettings } from './HolidaySettings';

export function CalendarSettings() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  return (
    <>
      <Card title="Kalender" hint="Gilt für alle Geräte; Design und Größe je Gerät unter „Anzeige“.">
        <SetRow title="Startansicht" hint="für alle Geräte, die unter Anzeige „Familie“ haben"><Seg value={s.calendar.defaultView} onChange={(v) => save.mutate({ calendar: { defaultView: v } })} options={CAL_VIEWS.map((v) => [v, VIEW_LABEL[v]])} /></SetRow>
        <SetRow title="Sichtbare Uhrzeiten" hint="Termine außerhalb werden am Rand angezeigt">
          <HourRange label="Sichtbar" from={s.calendar.dayStart} to={s.calendar.dayEnd} min={[0, 13]} max={[12, 24]}
            onFrom={(v) => save.mutate({ calendar: { dayStart: v } })} onTo={(v) => save.mutate({ calendar: { dayEnd: v } })} />
        </SetRow>
        <SetRow title="Kalenderwochen anzeigen"><Switch on={s.calendar.showWeekNumbers} onChange={(v) => save.mutate({ calendar: { showWeekNumbers: v } })} label="KW" /></SetRow>
        <SetRow title="Karte im Termin" hint="Standardmäßig aus. Zeigt eine kleine Karte zum Ort – dafür fragt Kompass den Ortstext einmal bei OpenStreetMap nach (nur beim Öffnen eines Termins, keine Namen oder Uhrzeiten).">
          <Switch on={s.calendar.map} onChange={(v) => save.mutate({ calendar: { map: v } })} label="Karte im Termin" />
        </SetRow>
        <SetRow title="Vergangene Termine abblenden"><Switch on={s.calendar.dimPast} onChange={(v) => save.mutate({ calendar: { dimPast: v } })} label="Abblenden" /></SetRow>
      </Card>
      <HolidaySettings />
    </>
  );
}
