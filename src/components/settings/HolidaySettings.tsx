import { REGIONS, type Region } from '../../../shared/holidays';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { Reveal } from '../Reveal';
import { Switch } from '../ui';
import { Card, SetRow } from './common';

/** Feiertage (Wohnort) + Schulferien (ein oder mehrere Bundeslaender, z. B. Berlin und Brandenburg) */
export function HolidaySettings() {
  const { settings } = useApp();
  const save = useSaveSettings();
  const h = settings.holidays;
  // Vom zuletzt gespeicherten Stand aus: zwei Länder schnell nacheinander antippen darf keins verlieren; mindestens eins bleibt
  const toggleSchool = (r: Region) =>
    save.mutate(({ holidays: { schoolRegions: on } }) => {
      const next = on.includes(r) ? on.filter((x) => x !== r) : [...on, r];
      return next.length ? { holidays: { schoolRegions: next } } : {};
    });
  return (
    <Card
      title="Feiertage & Schulferien"
      info="Die Daten kommen täglich von openholidaysapi.org. Ohne Internet berechnet Kompass die Feiertage selbst."
    >
      <SetRow title="Gesetzliche Feiertage" hint="Bundesland, in dem ihr wohnt">
        <select
          className="inline-input"
          value={h.region}
          onChange={(e) => save.mutate({ holidays: { region: e.target.value as Region } })}
          aria-label="Bundesland für gesetzliche Feiertage"
        >
          {Object.entries(REGIONS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <Switch on={h.public} onChange={(v) => save.mutate({ holidays: { public: v } })} label="Gesetzliche Feiertage" />
      </SetRow>
      <SetRow title="Schulferien" hint={h.school ? h.schoolRegions.map((r) => REGIONS[r]).join(', ') : 'Für ein oder mehrere Bundesländer'}>
        <Switch on={h.school} onChange={(v) => save.mutate({ holidays: { school: v } })} label="Schulferien anzeigen" />
      </SetRow>
      <Reveal open={h.school}>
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
      </Reveal>
    </Card>
  );
}
