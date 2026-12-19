// Zeiten je Wochentag eintragen (Sprechzeiten, Telefonsprechstunde): bis zu zwei Zeitfenster und ein kurzer Zusatz je Tag.
// Sa/So nur, wenn dort noch alte Zeiten stehen (zum Löschen) – am Wochenende gilt „geschlossen“. „Montag für Di–Fr übernehmen“ spart das Abtippen gleicher Tage. Prüfung wie am Server (shared/contactHours.ts).
import { Copy, Plus, X } from 'lucide-react';
import { DAY_LONG, DAY_NOTE_MAX, emptyWeek, isWeekend, MAX_SLOTS, type Slot, type Week } from '../../../shared/contactHours';

const NEW_SLOT: [Slot, Slot] = [
  ['08:00', '12:00'],
  ['14:00', '18:00'],
];

export function WeekEditor({ label, value, onChange }: { label: string; value: Week; onChange: (w: Week) => void }) {
  const week = value.length === 7 ? value : emptyWeek();
  const setDay = (i: number, p: Partial<Week[number]>) => onChange(week.map((d, j) => (j === i ? { ...d, ...p } : d)));
  const setTime = (i: number, s: number, k: 0 | 1, t: string) =>
    setDay(i, { slots: week[i]!.slots.map((x, j) => (j === s ? ((k === 0 ? [t, x[1]] : [x[0], t]) as Slot) : x)) });
  const mon = week[0]!;
  const copyMonday = () =>
    onChange(week.map((d, i) => (i >= 1 && i <= 4 ? { slots: mon.slots.map((s) => [...s] as Slot), note: mon.note } : d)));
  return (
    <div className="week-edit" role="group" aria-label={label}>
      {week.map((d, i) =>
        isWeekend(i) && !d.slots.length && !d.note ? null : (
          <div key={DAY_LONG[i]} className="week-day">
            <span className="week-name">{DAY_LONG[i]}</span>
            <div className="week-slots">
              {d.slots.map(([a, b], s) => (
                <span key={s} className="week-slot">
                  <input
                    type="time"
                    value={a}
                    required
                    onChange={(e) => setTime(i, s, 0, e.target.value)}
                    aria-label={`${label} ${DAY_LONG[i]} ${s + 1}. Beginn`}
                  />
                  <span aria-hidden>–</span>
                  <input
                    type="time"
                    value={b}
                    required
                    onChange={(e) => setTime(i, s, 1, e.target.value)}
                    aria-label={`${label} ${DAY_LONG[i]} ${s + 1}. Ende`}
                  />
                  <button
                    type="button"
                    className="btn ghost icon"
                    onClick={() => setDay(i, { slots: d.slots.filter((_, j) => j !== s) })}
                    aria-label={`${label} ${DAY_LONG[i]}: Zeit entfernen`}
                  >
                    <X size={16} />
                  </button>
                </span>
              ))}
              {d.slots.length < MAX_SLOTS && (
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => setDay(i, { slots: [...d.slots, NEW_SLOT[d.slots.length ? 1 : 0]] })}
                  aria-label={`${label} ${DAY_LONG[i]}: Zeit hinzufügen`}
                >
                  <Plus size={16} /> {d.slots.length ? 'Zeit' : 'geöffnet'}
                </button>
              )}
              <input
                className="week-note"
                value={d.note}
                onChange={(e) => setDay(i, { note: e.target.value })}
                maxLength={DAY_NOTE_MAX}
                placeholder="Zusatz, z. B. nur Termin"
                aria-label={`${label} ${DAY_LONG[i]}: Zusatz`}
              />
            </div>
          </div>
        ),
      )}
      <button type="button" className="btn ghost" onClick={copyMonday} disabled={!mon.slots.length && !mon.note}>
        <Copy size={16} /> Montag für Di–Fr übernehmen
      </button>
    </div>
  );
}
