import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { DEFAULT_PERIODS, MAX_PERIODS, SCHOOL_DAYS, cellKey, subjectColor } from '../../../shared/timetable';
import type { Member, Period, Timetable, TimetableCell } from '../../../shared/types';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { errMsg } from '../settings/common';
import { cssVars } from '../ui';

const DAY = ['', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'];
const SUBJECTS = ['Deutsch', 'Mathe', 'Englisch', 'Sachunterricht', 'Kunst', 'Musik', 'Sport', 'Ethik', 'Religion', 'Biologie', 'Geschichte', 'Erdkunde', 'Physik', 'Chemie', 'Informatik', 'Französisch'];

/**
 * Stundenplan eintragen: Zeiten links, Fach + Raum je Feld. Gleiche Faecher bekommen automatisch dieselbe Farbe.
 * „Gilt ab“: fuer Einschulung oder neues Schuljahr. `base` = neuer Plan als Kopie (dann ist das Datum Pflicht).
 */
export function TimetableEditor({ member, plan, base, onDone }: { member: Member; plan?: Timetable; base?: Timetable; onDone: () => void }) {
  const { toast } = useApp();
  const qc = useQueryClient();
  const src = plan ?? base;
  const [periods, setPeriods] = useState<Period[]>(src?.periods ?? DEFAULT_PERIODS.slice(0, 6));
  const [cells, setCells] = useState<Record<string, TimetableCell>>(src?.cells ?? {});
  const [validFrom, setValidFrom] = useState(plan?.validFrom ?? '');
  const [err, setErr] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['timetables'] });
  const save = useMutation({
    mutationFn: () => api.saveTimetable(member.id, { periods, cells, validFrom: validFrom || null, ...(plan ? { previousValidFrom: plan.validFrom } : {}) }),
    onSuccess: () => { void refresh(); onDone(); }, onError: (e) => setErr(errMsg(e)),
  });
  const submit = () => {
    setErr('');
    if (base && !validFrom) return setErr('Bitte angeben, ab wann der neue Plan gilt');
    if (base?.validFrom && validFrom <= base.validFrom) return setErr('Der neue Plan muss nach dem bisherigen beginnen');
    save.mutate();
  };
  const remove = useMutation({
    mutationFn: () => api.deleteTimetable(member.id, plan!.validFrom),
    onSuccess: () => { void refresh(); onDone(); if (plan) toast({ text: `Stundenplan von ${member.name} gelöscht`, undo: () => void api.saveTimetable(member.id, plan).then(refresh) }); },
  });

  const setCell = (k: string, p: Partial<TimetableCell>) => setCells((c) => ({ ...c, [k]: { ...(c[k] ?? { subject: '' }), ...p } }));
  const setTime = (i: number, p: Partial<Period>) => setPeriods((ps) => ps.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const addPeriod = () => setPeriods((ps) => [...ps, DEFAULT_PERIODS[ps.length] ?? { start: ps[ps.length - 1].end, end: ps[ps.length - 1].end }]);
  const used = [...new Set([...Object.values(cells).map((c) => c.subject).filter(Boolean), ...SUBJECTS])];

  return (
    <div className="tt editing">
      <div className="tt-top">
        <b className="tt-name">{base ? 'Neuer Stundenplan' : 'Stundenplan'} von {member.name}</b>
        <label className="row tt-from">Gilt ab
          <input type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} aria-label="Gilt ab" required={Boolean(base)} />
        </label>
        <span className="grow" />
        {plan && <button className="btn danger sm" onClick={() => remove.mutate()}><Trash2 size={15} /> Löschen</button>}
        <button className="btn ghost sm" onClick={onDone}>Abbrechen</button>
        <button className="btn sm" disabled={save.isPending} onClick={submit}>Speichern</button>
      </div>
      {err && <div className="note err">{err}</div>}
      <datalist id="tt-subjects">{used.map((s) => <option key={s} value={s} />)}</datalist>
      <div className="tt-grid scroll" style={cssVars({ '--rows': String(periods.length) })}>
        <div />
        {SCHOOL_DAYS.map((d, j) => <div key={d} className="tt-day" style={{ gridColumn: j + 2 }}>{DAY[d]}</div>)}
        {periods.map((p, i) => (
          <div key={i} className="tt-row">
            <div className="tt-time" style={{ gridRow: i + 2 }}>
              <b>{i + 1}.</b>
              <input type="time" value={p.start} onChange={(e) => setTime(i, { start: e.target.value })} aria-label={`${i + 1}. Stunde Beginn`} />
              <input type="time" value={p.end} onChange={(e) => setTime(i, { end: e.target.value })} aria-label={`${i + 1}. Stunde Ende`} />
            </div>
            {SCHOOL_DAYS.map((d, j) => {
              const k = cellKey(d, i);
              const c = cells[k];
              return (
                <div key={k} className="tt-cell edit" style={{ gridColumn: j + 2, gridRow: i + 2, ...cssVars({ '--c': c?.subject ? subjectColor(c.subject) : 'var(--soft)' }) }}>
                  <input list="tt-subjects" value={c?.subject ?? ''} onChange={(e) => setCell(k, { subject: e.target.value })} placeholder="Fach" maxLength={40} aria-label={`${DAY[d]}, ${i + 1}. Stunde`} />
                  <input className="room" value={c?.room ?? ''} onChange={(e) => setCell(k, { room: e.target.value })} placeholder="Raum" maxLength={20} aria-label={`Raum ${DAY[d]}, ${i + 1}. Stunde`} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn ghost sm" disabled={periods.length >= MAX_PERIODS} onClick={addPeriod}><Plus size={15} /> Stunde</button>
        <button className="btn ghost sm" disabled={periods.length <= 1} onClick={() => setPeriods((ps) => ps.slice(0, -1))}><Minus size={15} /> Letzte Stunde</button>
        <span className="hint">Leere Felder = frei. Gleiche Fächer bekommen automatisch dieselbe Farbe. „Gilt ab“ leer = gilt sofort; mit Datum z. B. für Einschulung oder das neue Schuljahr.</span>
      </div>
    </div>
  );
}
