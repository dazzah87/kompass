// Aufgabe: „Erinnerung aufs Handy“ an/aus; dann Uhrzeit und – je nach Wiederholung – Datum, Wochentag oder Tag im Monat.
import { defaultRemind, WEEKDAYS } from '../../../shared/todoReminders';
import type { Repeat, TodoRemind } from '../../../shared/types';
import { dayKey } from '../../lib/date';
import { Switch } from '../ui';
import { SlideMark } from '../SlideMark';

export function RemindPicker({
  repeat,
  value,
  onChange,
}: {
  repeat: Repeat;
  value: TodoRemind | null;
  onChange: (r: TodoRemind | null) => void;
}) {
  const set = (p: Partial<TodoRemind>) => value && onChange({ ...value, ...p });
  return (
    <div className="field">
      <label className="row pause-row u-m-0">
        <span className="grow">
          Erinnerung aufs Handy<small className="hint line">solange die Aufgabe offen ist</small>
        </span>
        <Switch
          on={Boolean(value)}
          onChange={(on) => onChange(on ? defaultRemind(repeat, dayKey(new Date())) : null)}
          label="Erinnerung aufs Handy"
        />
      </label>
      {value && (
        <div className="row remind-row">
          {repeat === 'none' && (
            <input type="date" value={value.date ?? ''} onChange={(e) => set({ date: e.target.value })} aria-label="Erinnerung am" />
          )}
          {repeat === 'weekly' && (
            <SlideMark className="seg" role="radiogroup" aria-label="Wochentag">
              {WEEKDAYS.map((w, i) => (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={value.weekday === i + 1}
                  className={value.weekday === i + 1 ? 'on' : ''}
                  onClick={() => set({ weekday: i + 1 })}
                >
                  {w}
                </button>
              ))}
            </SlideMark>
          )}
          {repeat === 'monthly' && (
            <label className="hour-range">
              am{' '}
              <input
                className="num-input"
                type="number"
                min={1}
                max={28}
                value={value.monthDay ?? 1}
                onChange={(e) => set({ monthDay: Math.min(28, Math.max(1, Number(e.target.value) || 1)) })}
                aria-label="Tag im Monat"
              />
              .
            </label>
          )}
          <label className="hour-range">
            um{' '}
            <input
              type="time"
              step={300}
              value={value.time}
              onChange={(e) => e.target.value && set({ time: e.target.value })}
              aria-label="Erinnerung um"
            />{' '}
            Uhr
          </label>
        </div>
      )}
    </div>
  );
}
