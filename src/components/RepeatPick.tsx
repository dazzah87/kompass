// „Wiederholen“ als Knopfreihe – im Termin, in der Aufgabe und bei den Vorlagen gleich: alles auf einen Blick, ein Tipp genügt.
import { FieldGroup } from './ui';

export function RepeatPick<T extends string>({
  values,
  labels,
  value,
  onChange,
}: {
  values: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <FieldGroup label="Wiederholen">
      <div className="row">
        {values.map((r) => (
          <button
            type="button"
            key={r}
            className={`btn sm ${value === r ? '' : 'ghost'}`}
            aria-pressed={value === r}
            onClick={() => onChange(r)}
          >
            {labels[r]}
          </button>
        ))}
      </div>
    </FieldGroup>
  );
}
