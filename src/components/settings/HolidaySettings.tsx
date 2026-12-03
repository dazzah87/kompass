import { REGIONS, type Region } from '../../../shared/holidays';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { Switch } from '../ui';
import { Card, SetRow } from './common';

/** Feiertage + Schulferien: Bundesland, in dem die Kinder zur Schule gehen */
export function HolidaySettings() {
  const { settings } = useApp();
  const save = useSaveSettings();
  const h = settings.holidays;
  return (
    <Card title="Feiertage & Schulferien" hint="Aktuelle Daten von openholidaysapi.org (täglich abgeglichen). Ohne Internet werden die Feiertage selbst berechnet.">
      <SetRow title="Bundesland" hint="Wo die Kinder zur Schule gehen">
        <select className="inline-input" value={h.region} onChange={(e) => save.mutate({ holidays: { region: e.target.value as Region } })} aria-label="Bundesland">
          {Object.entries(REGIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </SetRow>
      <SetRow title="Gesetzliche Feiertage"><Switch on={h.public} onChange={(v) => save.mutate({ holidays: { public: v } })} label="Feiertage anzeigen" /></SetRow>
      <SetRow title="Schulferien"><Switch on={h.school} onChange={(v) => save.mutate({ holidays: { school: v } })} label="Schulferien anzeigen" /></SetRow>
    </Card>
  );
}
