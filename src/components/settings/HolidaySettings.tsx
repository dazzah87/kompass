import { REGIONS, type Region } from '../../../shared/holidays';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { Switch } from '../ui';
import { Card, SetRow } from './common';

/** Feiertage (Wohnort) + Schulferien (ein oder mehrere Bundeslaender, z. B. Berlin und Brandenburg) */
export function HolidaySettings() {
  const { settings } = useApp();
  const save = useSaveSettings();
  const h = settings.holidays;
  const toggleSchool = (r: Region) => {
    const next = h.schoolRegions.includes(r) ? h.schoolRegions.filter((x) => x !== r) : [...h.schoolRegions, r];
    if (next.length) save.mutate({ holidays: { schoolRegions: next } });
  };
  return (
    <Card
      title="Feiertage & Schulferien"
      hint="Aktuelle Daten von openholidaysapi.org (täglich abgeglichen). Ohne Internet werden die Feiertage selbst berechnet."
    >
      <SetRow title="Gesetzliche Feiertage" hint="Bundesland, in dem ihr wohnt">
        <select
          className="inline-input"
          value={h.region}
          onChange={(e) => save.mutate({ holidays: { region: e.target.value as Region } })}
          aria-label="Bundesland für Feiertage"
        >
          {Object.entries(REGIONS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <Switch on={h.public} onChange={(v) => save.mutate({ holidays: { public: v } })} label="Feiertage anzeigen" />
      </SetRow>
      <SetRow title="Schulferien" hint="Ein oder mehrere Bundesländer (offizielle Kürzel, z. B. BE und BB)">
        <Switch on={h.school} onChange={(v) => save.mutate({ holidays: { school: v } })} label="Schulferien anzeigen" />
      </SetRow>
      {h.school && (
        <div className="region-chips codes" role="group" aria-label="Schulferien-Bundesländer">
          {(Object.entries(REGIONS) as [Region, string][]).map(([k, v]) => (
            <button
              key={k}
              type="button"
              className={`chip-btn${h.schoolRegions.includes(k) ? ' on' : ''}`}
              aria-pressed={h.schoolRegions.includes(k)}
              aria-label={v}
              title={v}
              onClick={() => toggleSchool(k)}
            >
              {k}
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}
