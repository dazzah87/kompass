import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { DEFAULT_PERIODS, MAX_PERIODS, SCHOOL_DAYS, abStartFor, cellKey, subjectColor, weekLetter } from '../../../shared/timetable';
import { dayKey } from '../../lib/date';
import { Switch } from '../ui';
import type { Member, Period, Timetable, TimetableCell } from '../../../shared/types';
import { api } from '../../api';
import { useUndo } from '../../useUndo';
import { errMsg } from '../settings/common';
import { cssVars } from '../ui';

const DAY = ['', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'];
const SUBJECTS = [
  'Deutsch',
  'Mathe',
  'Englisch',
  'Sachunterricht',
  'Kunst',
  'Musik',
  'Sport',
  'Ethik',
  'Religion',
  'Biologie',
  'Geschichte',
  'Erdkunde',
  'Physik',
  'Chemie',
  'Informatik',
  'Französisch',
];

/**
 * Stundenplan eintragen: Zeiten links, Fach + Raum je Feld. Gleiche Faecher bekommen automatisch dieselbe Farbe.
 * „Gilt ab“: fuer Einschulung oder neues Schuljahr. `base` = neuer Plan als Kopie (dann ist das Datum Pflicht).
 */
export function TimetableEditor({
  member,
  plan,
  base,
  onDone,
}: {
  member: Member;
  plan?: Timetable;
  base?: Timetable;
  onDone: () => void;
}) {
  const undo = useUndo();
  const qc = useQueryClient();
  const src = plan ?? base;
  const [periods, setPeriods] = useState<Period[]>(src?.periods ?? DEFAULT_PERIODS.slice(0, 6));
  const [cellsA, setCellsA] = useState<Record<string, TimetableCell>>(src?.cells ?? {});
  // A/B-Wochen: zweiter Plan (null = jede Woche gleich), Startwoche, gerade bearbeitete Woche
  const [cellsB, setCellsB] = useState<Record<string, TimetableCell> | null>(src?.cellsB ?? null);
  const today = dayKey(new Date());
  const [abStart, setAbStart] = useState(src?.abStart ?? abStartFor(today, 'A'));
  const [week, setWeek] = useState<'A' | 'B'>('A');
  const cells = week === 'B' && cellsB ? cellsB : cellsA;
  const setCells =
    week === 'B' && cellsB
      ? (f: (c: Record<string, TimetableCell>) => Record<string, TimetableCell>) => setCellsB((c) => f(c ?? {}))
      : setCellsA;
  const thisWeek = weekLetter({ cellsB: cellsB ?? {}, abStart }, today);
  const [validFrom, setValidFrom] = useState(plan?.validFrom ?? '');
  const [err, setErr] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['timetables'] });
  const save = useMutation({
    meta: { errorShown: true },
    mutationFn: () =>
      api.saveTimetable(member.id, {
        periods,
        cells: cellsA,
        validFrom: validFrom || null,
        ...(cellsB ? { cellsB, abStart } : {}),
        ...(plan ? { previousValidFrom: plan.validFrom } : {}),
      }),
    onSuccess: () => Promise.all([refresh(), onDone()]),
    onError: (e) => setErr(errMsg(e)),
  });
  const submit = () => {
    setErr('');
    if (base && !validFrom) return setErr('Bitte angeben, ab wann der neue Plan gilt');
    if (base?.validFrom && validFrom <= base.validFrom) return setErr('Der neue Plan muss nach dem bisherigen beginnen');
    save.mutate();
  };
  const remove = useMutation({
    mutationFn: () => api.deleteTimetable(member.id, plan!.validFrom),
    onSuccess: () => {
      void refresh();
      onDone();
      if (plan) undo.after(`Stundenplan von ${member.name} gelöscht`, () => api.saveTimetable(member.id, plan).then(refresh));
    },
  });

  const setCell = (k: string, p: Partial<TimetableCell>) => setCells((c) => ({ ...c, [k]: { ...(c[k] ?? { subject: '' }), ...p } }));
  const setTime = (i: number, p: Partial<Period>) => setPeriods((ps) => ps.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const addPeriod = () =>
    setPeriods((ps) => [...ps, DEFAULT_PERIODS[ps.length] ?? { start: ps.at(-1)?.end ?? '08:00', end: ps.at(-1)?.end ?? '08:45' }]);
  const used = [
    ...new Set(
      [...Object.values(cellsA), ...Object.values(cellsB ?? {})]
        .map((c) => c.subject)
        .filter(Boolean)
        .concat(SUBJECTS),
    ),
  ];

  return (
    <div className="tt editing">
      <div className="tt-top">
        <b className="tt-name">
          {base ? 'Neuer Stundenplan' : 'Stundenplan'} von {member.name}
        </b>
        <label className="row tt-from">
          Gilt ab
          <input
            type="date"
            value={validFrom}
            onChange={(e) => setValidFrom(e.target.value)}
            aria-label="Gilt ab"
            required={Boolean(base)}
          />
        </label>
        <span className="grow" />
        {plan && (
          <button className="btn danger sm" onClick={() => remove.mutate()}>
            <Trash2 size={16} /> Löschen
          </button>
        )}
        <button className="btn ghost sm" onClick={onDone}>
          Abbrechen
        </button>
        <button className="btn sm" disabled={save.isPending} onClick={submit}>
          Speichern
        </button>
      </div>
      {err && <div className="note err">{err}</div>}
      <div className="row tt-ab">
        <label className="row">
          <Switch
            on={Boolean(cellsB)}
            onChange={(on) => {
              setCellsB(on ? { ...cellsA } : null);
              setWeek('A');
            }}
            label="A/B-Wochen"
          />{' '}
          A/B-Wochen (im Wechsel)
        </label>
        {cellsB && (
          <>
            <div className="seg" role="radiogroup" aria-label="Woche bearbeiten">
              {(['A', 'B'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={week === w}
                  className={week === w ? 'on' : ''}
                  onClick={() => setWeek(w)}
                >
                  {w}-Woche
                </button>
              ))}
            </div>
            <span className="hint">Diese Woche ist eine</span>
            <div className="seg" role="radiogroup" aria-label="Diese Woche ist">
              {(['A', 'B'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={thisWeek === w}
                  className={thisWeek === w ? 'on' : ''}
                  onClick={() => setAbStart(abStartFor(today, w))}
                >
                  {w}-Woche
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <datalist id="tt-subjects">
        {used.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <div className="tt-grid scroll" style={cssVars({ '--rows': String(periods.length) })}>
        <div />
        {SCHOOL_DAYS.map((d, j) => (
          <div key={d} className="tt-day" style={{ gridColumn: j + 2 }}>
            {DAY[d]}
          </div>
        ))}
        {periods.map((p, i) => (
          <div key={i} className="tt-row">
            <div className="tt-time" style={{ gridRow: i + 2 }}>
              <b>{i + 1}.</b>
              <input
                type="time"
                value={p.start}
                onChange={(e) => setTime(i, { start: e.target.value })}
                aria-label={`${i + 1}. Stunde Beginn`}
              />
              <input type="time" value={p.end} onChange={(e) => setTime(i, { end: e.target.value })} aria-label={`${i + 1}. Stunde Ende`} />
            </div>
            {SCHOOL_DAYS.map((d, j) => {
              const k = cellKey(d, i);
              const c = cells[k];
              return (
                <div
                  key={k}
                  className="tt-cell edit"
                  style={{ gridColumn: j + 2, gridRow: i + 2, ...cssVars({ '--c': c?.subject ? subjectColor(c.subject) : 'var(--soft)' }) }}
                >
                  <input
                    list="tt-subjects"
                    value={c?.subject ?? ''}
                    onChange={(e) => setCell(k, { subject: e.target.value })}
                    placeholder="Fach"
                    maxLength={40}
                    aria-label={`${DAY[d]}, ${i + 1}. Stunde`}
                  />
                  <input
                    className="room"
                    value={c?.room ?? ''}
                    onChange={(e) => setCell(k, { room: e.target.value })}
                    placeholder="Raum"
                    maxLength={20}
                    aria-label={`Raum ${DAY[d]}, ${i + 1}. Stunde`}
                  />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="row u-mt-5">
        <button className="btn ghost sm" disabled={periods.length >= MAX_PERIODS} onClick={addPeriod}>
          <Plus size={16} /> Stunde
        </button>
        <button className="btn ghost sm" disabled={periods.length <= 1} onClick={() => setPeriods((ps) => ps.slice(0, -1))}>
          <Minus size={16} /> Letzte Stunde
        </button>
        <span className="hint">
          Leere Felder = frei. Gleiche Fächer bekommen automatisch dieselbe Farbe. „Gilt ab“ leer = gilt sofort; mit Datum z. B. für
          Einschulung oder das neue Schuljahr.
        </span>
      </div>
    </div>
  );
}
