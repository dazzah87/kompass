import { Cloud, House } from 'lucide-react';
import type { TargetOption } from '../../lib/targets';

/** Auswahl, in welches Konto ein neuer Termin geschrieben wird (nur bei mehr als einer Möglichkeit). */
export function TargetPicker({
  options,
  value,
  onChange,
}: {
  options: TargetOption[];
  value: string | null;
  onChange: (key: string) => void;
}) {
  if (options.length < 2) return null;
  const remote = options.filter((o) => o.target).length;
  return (
    <div className="field">
      <label>{remote > 1 ? 'In welchem Kalender speichern?' : 'Speichern in'}</label>
      <div className="targets" role="radiogroup">
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={value === o.key}
            className={`chip-btn${value === o.key ? ' on' : ''}`}
            onClick={() => onChange(o.key)}
          >
            {o.target ? <Cloud size={16} /> : <House size={16} />} {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
