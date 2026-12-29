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
      <Card title="Darstellung" hint="Gilt für alle Geräte. Startansicht und Größe stehen unter „Anzeige“.">
        <SetRow title="Immer sichtbare Uhrzeiten" hint="Für frühere oder spätere Termine wächst die Woche von selbst">
          <HourRange
            label="Immer sichtbare Uhrzeiten"
            from={s.calendar.dayStart}
            to={s.calendar.dayEnd}
            min={[0, 13]}
            max={[12, 24]}
            onFrom={(v) => save.mutate({ calendar: { dayStart: v } })}
            onTo={(v) => save.mutate({ calendar: { dayEnd: v } })}
          />
        </SetRow>
        <SetRow title="Kalenderwochen anzeigen">
          <Switch
            on={s.calendar.showWeekNumbers}
            onChange={(v) => save.mutate({ calendar: { showWeekNumbers: v } })}
            label="Kalenderwochen anzeigen"
          />
        </SetRow>
        <SetRow
          title="Karte im Termin"
          hint="Kleine Karte zum Ort"
          info="Dafür fragt Kompass beim Öffnen eines Termins einmal den Ortstext bei OpenStreetMap ab. Namen und Uhrzeiten gehen nicht mit."
        >
          <Switch on={s.calendar.map} onChange={(v) => save.mutate({ calendar: { map: v } })} label="Karte im Termin" />
        </SetRow>
        <SetRow title="Vergangene Termine abblenden">
          <Switch
            on={s.calendar.dimPast}
            onChange={(v) => save.mutate({ calendar: { dimPast: v } })}
            label="Vergangene Termine abblenden"
          />
        </SetRow>
      </Card>
      <HolidaySettings />
    </>
  );
}
