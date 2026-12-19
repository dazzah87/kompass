// Termin-Formular: Wann? Ein Tag mit „von – bis“; Ende-Datum nur bei mehrtaegigen Terminen. Schnellwahl der Dauer.
import { durationMinutes, moveStartDate, moveStartTime, withDuration, type EventForm } from '../../lib/eventForm';
import { Switch, Field } from '../ui';

const DURATIONS: [number, string][] = [
  [30, '30 Min'],
  [60, '1 Std'],
  [120, '2 Std'],
];

export function EventWhen({ f, setF, multi }: { f: EventForm; setF: (f: EventForm) => void; multi: boolean }) {
  const set = (p: Partial<EventForm>) => setF({ ...f, ...p });
  const minutes = durationMinutes(f);
  const date = (label: string) => (
    <Field label={label}>
      <input type="date" value={f.date} onChange={(e) => setF(moveStartDate(f, e.target.value))} aria-label="Datum" />
    </Field>
  );
  const endDate = (
    <Field label="Bis">
      <input type="date" value={f.endDate} min={f.date} onChange={(e) => set({ endDate: e.target.value })} aria-label="Ende Datum" />
    </Field>
  );
  return (
    <>
      {f.allDay ? (
        <div className="field-row u-cols-2">
          {date('Von')}
          {endDate}
        </div>
      ) : multi ? (
        <div className="field-row date-time">
          {date('Beginn')}
          <div className="field">
            <label>&nbsp;</label>
            <input
              type="time"
              value={f.from}
              step={300}
              onChange={(e) => setF(moveStartTime(f, e.target.value))}
              aria-label="Beginn Uhrzeit"
            />
          </div>
          <Field label="Ende">
            <input type="date" value={f.endDate} min={f.date} onChange={(e) => set({ endDate: e.target.value })} aria-label="Ende Datum" />
          </Field>
          <div className="field">
            <label>&nbsp;</label>
            <input type="time" value={f.to} step={300} onChange={(e) => set({ to: e.target.value })} aria-label="Ende Uhrzeit" />
          </div>
        </div>
      ) : (
        <div className="field-row when-row">
          {date('Wann?')}
          <Field label="von">
            <input
              type="time"
              value={f.from}
              step={300}
              onChange={(e) => setF(moveStartTime(f, e.target.value))}
              aria-label="Beginn Uhrzeit"
            />
          </Field>
          <Field label="bis">
            <input type="time" value={f.to} step={300} onChange={(e) => set({ to: e.target.value })} aria-label="Ende Uhrzeit" />
          </Field>
        </div>
      )}
      <div className="row u-mb-6">
        {!f.allDay &&
          DURATIONS.map(([m, label]) => (
            <button key={m} type="button" className={`chip-btn${minutes === m ? ' on' : ''}`} onClick={() => setF(withDuration(f, m))}>
              {label}
            </button>
          ))}
        <label className="row allday-switch">
          Ganztägig <Switch on={f.allDay} onChange={(allDay) => set({ allDay })} label="Ganztägig" />
        </label>
      </div>
    </>
  );
}
