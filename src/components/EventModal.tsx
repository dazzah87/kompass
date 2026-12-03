import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { parseISO } from 'date-fns';
import { Lock, MapPin, Trash2 } from 'lucide-react';
import type { CalendarEvent } from '../../shared/types';
import { ApiError, api, type EventInput } from '../api';
import { useApp, type EventDraft } from '../ctx';
import { colorOf, fmt, memberOf, timeRange } from '../lib/date';
import { formToInput, initialForm, moveStartDate, type EventForm } from '../lib/eventForm';
import { MemberPicker, Modal, Switch, cssVars } from './ui';

const isEvent = (x: CalendarEvent | EventDraft): x is CalendarEvent => 'id' in x;

export function EventModal({ src, onClose }: { src: CalendarEvent | EventDraft; onClose: () => void }) {
  const { members, me } = useApp();
  const qc = useQueryClient();
  const existing = isEvent(src) ? src : null;
  const [f, setF] = useState<EventForm>(() => initialForm(src, me.memberId));
  const [err, setErr] = useState('');
  const set = (p: Partial<EventForm>) => setF((x) => ({ ...x, ...p }));
  const done = () => { void qc.invalidateQueries({ queryKey: ['events'] }); onClose(); };
  const onError = (e: unknown) => setErr(e instanceof ApiError ? e.message : 'Speichern fehlgeschlagen');

  const saveM = useMutation({
    mutationFn: (v: EventInput) => (existing ? api.updateEvent(existing.id, v) : api.addEvent(v)),
    onSuccess: done, onError,
  });
  const delM = useMutation({ mutationFn: () => api.deleteEvent(existing!.id), onSuccess: done, onError });

  // Termine aus Google/Outlook: nur ansehen
  if (existing && existing.origin !== 'local') {
    const m = memberOf(members, existing.memberId);
    return (
      <Modal title="Termin" onClose={onClose}>
        <div className="ev-detail" style={cssVars({ '--c': colorOf(members, existing.memberId) })}>
          <div className="t">{existing.title}</div>
          <div className="muted" style={{ fontWeight: 600 }}>{fmt(parseISO(existing.start), 'EEEE, d. MMMM')} · {timeRange(existing)}</div>
          {existing.location && <div style={{ marginTop: 6 }}><MapPin size={15} /> {existing.location}</div>}
          <div className="hint" style={{ marginTop: 6 }}>{m ? `${m.emoji} ${m.name}` : 'Familie'}</div>
        </div>
        <div className="note"><Lock size={14} /> Aus „{existing.calendarName}“ – bitte dort bearbeiten. Änderungen erscheinen hier nach wenigen Minuten.</div>
      </Modal>
    );
  }

  const submit = () => {
    setErr('');
    const v = formToInput(f);
    if (typeof v === 'string') setErr(v);
    else saveM.mutate(v);
  };

  return (
    <Modal title={existing ? 'Termin bearbeiten' : 'Neuer Termin'} onClose={onClose} color={colorOf(members, f.memberId)}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="field">
          <input autoFocus={!existing} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="Titel, z. B. ⚽ Fußball" maxLength={120} aria-label="Titel" />
        </div>
        <div className="field"><label>Für wen?</label><MemberPicker members={members} value={f.memberId} onChange={(memberId) => set({ memberId })} /></div>
        <div className="list-item" style={{ borderBottom: 0, paddingTop: 0 }}>
          <div className="grow"><b>Ganztägig</b></div>
          <Switch on={f.allDay} onChange={(allDay) => set({ allDay })} label="Ganztägig" />
        </div>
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
        <div className="field"><input value={f.location} onChange={(e) => set({ location: e.target.value })} placeholder="Ort (optional)" maxLength={120} aria-label="Ort" /></div>
        <div className="field"><textarea value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Notiz (optional)" maxLength={1000} aria-label="Notiz" /></div>
        {err && <div className="note err">{err}</div>}
        <div className="row sp">
          {existing
            ? <button type="button" className="btn danger" onClick={() => confirm('Termin löschen?') && delM.mutate()}><Trash2 size={18} /> Löschen</button>
            : <span />}
          <div className="row">
            <button type="button" className="btn ghost" onClick={onClose}>Abbrechen</button>
            <button className="btn" type="submit" disabled={saveM.isPending}>Speichern</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
