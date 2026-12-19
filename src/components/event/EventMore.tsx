// Termin-Formular: alles Seltene hinter „Mehr“ – zugeklappt steht eine Kurzfassung des Eingestellten.
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { REPEATS, REPEAT_LABEL } from '../../../shared/recurrence';
import { moreSummary, type EventForm } from '../../lib/eventForm';
import { reminderFromValue, reminderOptions, reminderValue } from '../../lib/reminderChoice';
import type { TargetOption } from '../../lib/targets';
import { Switch, Field } from '../ui';
import { TargetPicker } from './TargetPicker';

export function EventMore({
  f,
  setF,
  multi,
  setMulti,
  isRemote,
  toRemote,
  schoolHolidays,
  vacations,
  joy,
  school,
  targets,
}: {
  f: EventForm;
  setF: (f: EventForm) => void;
  multi: boolean;
  setMulti: (v: boolean) => void;
  isRemote: boolean;
  toRemote: boolean;
  schoolHolidays: boolean;
  /** Urlaubsansicht eingeschaltet ⇒ Schalter „Urlaub“ anbieten (nur eigene Termine; Online-Termine: „Urlaub“ im Titel) */
  vacations: boolean;
  /** Countdown in „Mein Tag“ eingeschaltet ⇒ Schalter „Vorfreude“ anbieten (nur eigene Termine) */
  joy: boolean;
  /** Stundenplan eingeschaltet ⇒ Schalter „Schulfrei“ bei ganztägigen eigenen Terminen */
  school: boolean;
  /** Kalender-Auswahl, wenn sie vorbelegt ist (sonst steht sie oben, weil gewaehlt werden muss) */
  targets?: { options: TargetOption[]; value: string | null; onChange: (k: string) => void };
}) {
  const target = targets?.options.find((o) => o.key === targets.value);
  const summary = moreSummary(f, (r) => REPEAT_LABEL[r], targets && targets.options.length > 1 ? target?.label : undefined);
  const [open, setOpen] = useState(Boolean(summary) && !targets);
  const set = (p: Partial<EventForm>) => setF({ ...f, ...p });
  return (
    <div className="more">
      <button type="button" className="more-toggle press" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        <b>Mehr</b>
        <span className="hint">
          {summary || (isRemote ? 'Ort, Notiz' : toRemote ? 'Wiederholen, Ort, Notiz' : 'Wiederholen, Erinnerung, Ort, Notiz')}
        </span>
      </button>
      {open && (
        <div className="more-body">
          {!isRemote && (
            <div className="field-row u-cols-2">
              <Field label="Wiederholen">
                <select value={f.repeat} onChange={(e) => set({ repeat: e.target.value as EventForm['repeat'] })}>
                  {REPEATS.map((r) => (
                    <option key={r} value={r}>
                      {REPEAT_LABEL[r]}
                    </option>
                  ))}
                </select>
              </Field>
              {f.repeat !== 'none' && (
                <Field label="bis (optional)">
                  <input type="date" value={f.repeatUntil} min={f.date} onChange={(e) => set({ repeatUntil: e.target.value })} />
                </Field>
              )}
            </div>
          )}
          {!toRemote && f.repeat !== 'none' && (
            <label className="row pause-row">
              <span className="grow">
                In den Schulferien pausieren
                {!schoolHolidays && <small className="hint line">Schulferien in Einstellungen → Kalender einschalten</small>}
              </span>
              <Switch
                on={f.pauseInHolidays}
                onChange={(pauseInHolidays) => set({ pauseInHolidays })}
                label="In den Schulferien pausieren"
              />
            </label>
          )}
          {vacations && !toRemote && (
            <label className="row pause-row">
              <span className="grow">
                Urlaub<small className="hint line">erscheint in der Urlaubsansicht</small>
              </span>
              <Switch on={f.vacation} onChange={(vacation) => set({ vacation })} label="Urlaub" />
            </label>
          )}
          {joy && !toRemote && !isRemote && (
            <label className="row pause-row">
              <span className="grow">
                Vorfreude<small className="hint line">Countdown für die Kinder in „Mein Tag“</small>
              </span>
              <Switch on={f.countdown} onChange={(countdown) => set({ countdown })} label="Vorfreude" />
            </label>
          )}
          {school && f.allDay && !toRemote && !isRemote && (
            <label className="row pause-row">
              <span className="grow">
                Schulfrei<small className="hint line">kein Stundenplan, keine Aufgaben „an Schultagen“</small>
              </span>
              <Switch on={f.schoolFree} onChange={(schoolFree) => set({ schoolFree })} label="Schulfrei" />
            </label>
          )}
          {!toRemote && !isRemote && (
            <Field
              label={
                <>
                  Erinnerung aufs Handy<small className="hint line">an alle, für die der Termin gilt</small>
                </>
              }
            >
              <select value={reminderValue(f.reminders, f.allDay)} onChange={(e) => set({ reminders: reminderFromValue(e.target.value) })}>
                {reminderOptions(f.allDay).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {(toRemote || isRemote) && (
            <p className="hint">Erinnerungen für Online-Termine stellst du im jeweiligen Kalender ein (Google, Outlook, iCloud).</p>
          )}
          <div className="field">
            <input
              value={f.location}
              onChange={(e) => set({ location: e.target.value })}
              placeholder="Ort"
              maxLength={120}
              aria-label="Ort"
            />
          </div>
          <div className="field">
            <textarea
              value={f.notes}
              onChange={(e) => set({ notes: e.target.value })}
              placeholder="Notiz"
              maxLength={1000}
              aria-label="Notiz"
            />
          </div>
          {!f.allDay && (
            <label className="row pause-row">
              <span className="grow">Endet an einem anderen Tag</span>
              <Switch
                on={multi}
                onChange={(v) => {
                  setMulti(v);
                  if (!v) set({ endDate: f.date });
                }}
                label="Endet an einem anderen Tag"
              />
            </label>
          )}
          {targets && <TargetPicker {...targets} />}
        </div>
      )}
    </div>
  );
}
