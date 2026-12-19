import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { Card } from './common';

/** Name der Familie (oben im Kalender) – gespeichert beim Verlassen des Felds */
export function FamilyName() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  return (
    <Card title="Familienname">
      <div className="field">
        <label htmlFor="fn">Name der Familie (oben im Kalender)</label>
        <input
          id="fn"
          key={s.familyName}
          defaultValue={s.familyName}
          maxLength={40}
          onBlur={(e) => e.target.value.trim() && e.target.value !== s.familyName && save.mutate({ familyName: e.target.value })}
        />
      </div>
    </Card>
  );
}
