// Reiter „Kalender“: Kalender verbinden (je Person + Familie), wie der Kalender fuer alle aussieht, Feiertage und Schulferien.
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { Switch } from '../ui';
import { Card, HourRange, SetRow } from './common';
import { CalendarSources } from './CalendarSources';
import { HolidaySettings } from './HolidaySettings';

export function CalendarSettings() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  return (
    <>
      <CalendarSources />
      <Card title="Darstellung" hint="Gilt für alle Geräte. Startansicht, Design und Größe stehen unter „Anzeige“.">
        <SetRow title="Immer sichtbare Uhrzeiten" hint="Frühere oder spätere Termine erweitern die Woche von selbst">
          <HourRange
            label="Sichtbar"
            from={s.calendar.dayStart}
            to={s.calendar.dayEnd}
            min={[0, 13]}
            max={[12, 24]}
            onFrom={(v) => save.mutate({ calendar: { dayStart: v } })}
            onTo={(v) => save.mutate({ calendar: { dayEnd: v } })}
          />
        </SetRow>
        <SetRow title="Kalenderwochen anzeigen">
          <Switch on={s.calendar.showWeekNumbers} onChange={(v) => save.mutate({ calendar: { showWeekNumbers: v } })} label="KW" />
        </SetRow>
        <SetRow
          title="Karte im Termin"
          hint="Standardmäßig aus. Zeigt eine kleine Karte zum Ort – dafür fragt Kompass den Ortstext einmal bei OpenStreetMap nach (nur beim Öffnen eines Termins, keine Namen oder Uhrzeiten)."
        >
          <Switch on={s.calendar.map} onChange={(v) => save.mutate({ calendar: { map: v } })} label="Karte im Termin" />
        </SetRow>
        <SetRow title="Vergangene Termine abblenden">
          <Switch on={s.calendar.dimPast} onChange={(v) => save.mutate({ calendar: { dimPast: v } })} label="Abblenden" />
        </SetRow>
      </Card>
      <HolidaySettings />
    </>
  );
}
