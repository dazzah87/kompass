import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { parseISO } from 'date-fns';
import { ChevronDown, Repeat, Trash2 } from 'lucide-react';
import { REPEATS, REPEAT_LABEL } from '../../../shared/recurrence';
import type { CalendarEvent, LocalEvent } from '../../../shared/types';
import { api, type EventInput } from '../../api';
import { useApp, type EventDraft } from '../../ctx';
import { dayKey, eventColor, fmt } from '../../lib/date';
import { durationMinutes, formToInput, initialForm, moveStartDate, withDuration, type EventForm } from '../../lib/eventForm';
import { errMsg } from '../settings/common';
import { Modal, MultiMemberPicker, Switch } from '../ui';
import { EventDetails } from './EventDetails';

const isEvent = (x: CalendarEvent | EventDraft): x is CalendarEvent => 'id' in x;
const DURATIONS: [number, string][] = [[30, '30 Min'], [60, '1 Std'], [120, '2 Std']];

/** Gespeicherten Termin wieder in API-Daten umwandeln (fuer "Rueckgaengig") */
const toInput = ({ title, start, end, allDay, memberIds, repeat, repeatUntil, location, notes }: LocalEvent): EventInput =>
  ({ title, start, end, allDay, memberIds, repeat, repeatUntil, location, notes });

export function EventModal({ src, onClose }: { src: CalendarEvent | EventDraft; onClose: () => void }) {
  const existing = isEvent(src) ? src : null;
  if (existing && !existing.local) return <EventDetails e={existing} onClose={onClose} />;
  return <EventEditor existing={existing} src={src} onClose={onClose} />;
}

function EventEditor({ existing, src, onClose }: { existing: CalendarEvent | null; src: CalendarEvent | EventDraft; onClose: () => void }) {
  const { members, me, toast } = useApp();
  const qc = useQueryClient();
  const series = existing?.local;
  const isSeries = Boolean(series && series.repeat !== 'none');
  const [f, setF] = useState<EventForm>(() => initialForm(src, me.memberId));
  const [more, setMore] = useState(Boolean(f.location || f.notes || f.repeat !== 'none'));
  const [askDelete, setAskDelete] = useState(false);
  const [err, setErr] = useState('');
  const set = (p: Partial<EventForm>) => setF((x) => ({ ...x, ...p }));
  const refresh = () => qc.invalidateQueries({ queryKey: ['events'] });
  const finish = () => { void refresh(); onClose(); };

  const save = useMutation({ mutationFn: (v: EventInput) => (series ? api.updateEvent(series.id, v) : api.addEvent(v)), onSuccess: finish, onError: (e) => setErr(errMsg(e)) });
  const removeAll = useMutation({
    mutationFn: () => api.deleteEvent(series!.id),
    onSuccess: () => { finish(); toast({ text: `„${series!.title}“ gelöscht`, undo: () => void api.addEvent(toInput(series!)).then(refresh) }); },
  });
  const occurrence = existing ? dayKey(parseISO(existing.start)) : '';
  const removeOne = useMutation({
    mutationFn: () => api.skipOccurrence(series!.id, occurrence),
    onSuccess: () => { finish(); toast({ text: `Termin am ${fmt(parseISO(occurrence), 'd. MMMM')} entfällt`, undo: () => void api.unskipOccurrence(series!.id, occurrence).then(refresh) }); },
  });

  const submit = () => {
    setErr('');
    const v = formToInput(f);
    if (typeof v === 'string') setErr(v);
    else save.mutate(v);
  };
  const minutes = durationMinutes(f);

  return (
    <Modal title={series ? 'Termin bearbeiten' : 'Neuer Termin'} onClose={onClose} color={eventColor(members, f)}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {isSeries && <div className="note"><Repeat size={14} /> Serie ({REPEAT_LABEL[series!.repeat]}) – Änderungen gelten für alle Termine.</div>}
        <div className="field">
          <input autoFocus={!series} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="Was? z. B. ⚽ Fußball" maxLength={120} aria-label="Titel" />
        </div>
        <div className="field"><label>Für wen? (mehrere möglich)</label><MultiMemberPicker members={members} value={f.memberIds} onChange={(memberIds) => set({ memberIds })} /></div>
        {f.allDay ? (
          <div className="field-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="field"><label>Von</label><input type="date" value={f.date} onChange={(e) => setF(moveStartDate(f, e.target.value))} /></div>
            <div className="field"><label>Bis</label><input type="date" value={f.endDate} min={f.date} onChange={(e) => set({ endDate: e.target.value })} /></div>
          </div>
        ) : (
          <div className="field-row" style={{ gridTemplateColumns: '1.4fr 1fr' }}>
            <div className="field"><label>Beginn</label><input type="date" value={f.date} onChange={(e) => setF(moveStartDate(f, e.target.value))} /></div>
            <div className="field"><label>&nbsp;</label><input type="time" value={f.from} step={300} onChange={(e) => set({ from: e.target.value })} aria-label="Beginn Uhrzeit" /></div>
            <div className="field"><label>Ende</label><input type="date" value={f.endDate} min={f.date} onChange={(e) => set({ endDate: e.target.value })} /></div>
            <div className="field"><label>&nbsp;</label><input type="time" value={f.to} step={300} onChange={(e) => set({ to: e.target.value })} aria-label="Ende Uhrzeit" /></div>
          </div>
        )}
        <div className="row" style={{ marginBottom: 12 }}>
          {!f.allDay && DURATIONS.map(([m, label]) => (
            <button key={m} type="button" className={`chip-btn${minutes === m ? ' on' : ''}`} onClick={() => setF(withDuration(f, m))}>{label}</button>
          ))}
          <label className="row" style={{ marginLeft: 'auto', gap: 8, fontWeight: 650 }}>Ganztägig <Switch on={f.allDay} onChange={(allDay) => set({ allDay })} label="Ganztägig" /></label>
        </div>

        {!more && <button type="button" className="btn ghost sm" style={{ marginBottom: 12 }} onClick={() => setMore(true)}><ChevronDown size={16} /> Wiederholen, Ort, Notiz</button>}
        {more && (
          <>
            <div className="field-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div className="field"><label>Wiederholen</label>
                <select value={f.repeat} onChange={(e) => set({ repeat: e.target.value as EventForm['repeat'] })}>
                  {REPEATS.map((r) => <option key={r} value={r}>{REPEAT_LABEL[r]}</option>)}
                </select>
              </div>
              {f.repeat !== 'none' && (
                <div className="field"><label>bis (optional)</label><input type="date" value={f.repeatUntil} min={f.date} onChange={(e) => set({ repeatUntil: e.target.value })} /></div>
              )}
            </div>
            <div className="field"><input value={f.location} onChange={(e) => set({ location: e.target.value })} placeholder="Ort" maxLength={120} aria-label="Ort" /></div>
            <div className="field"><textarea value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Notiz" maxLength={1000} aria-label="Notiz" /></div>
          </>
        )}

        {err && <div className="note err">{err}</div>}
        {askDelete && isSeries ? (
          <div className="note">
            <b>Was soll gelöscht werden?</b>
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" className="btn ghost sm" onClick={() => removeOne.mutate()}>Nur am {fmt(parseISO(occurrence), 'd. MMMM')}</button>
              <button type="button" className="btn danger sm" onClick={() => removeAll.mutate()}>Ganze Serie</button>
              <button type="button" className="btn ghost sm" onClick={() => setAskDelete(false)}>Abbrechen</button>
            </div>
          </div>
        ) : (
          <div className="row sp">
            {series
              ? <button type="button" className="btn danger" onClick={() => (isSeries ? setAskDelete(true) : removeAll.mutate())}><Trash2 size={18} /> Löschen</button>
              : <span />}
            <div className="row">
              <button type="button" className="btn ghost" onClick={onClose}>Abbrechen</button>
              <button className="btn" type="submit" disabled={save.isPending}>Speichern</button>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
