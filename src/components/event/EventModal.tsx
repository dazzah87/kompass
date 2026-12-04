import { useMemo, useState } from 'react';
import { ChevronDown, Cloud, Repeat, Trash2 } from 'lucide-react';
import { REPEATS, REPEAT_LABEL } from '../../../shared/recurrence';
import type { CalendarEvent } from '../../../shared/types';
import { useApp, type EventDraft } from '../../ctx';
import { useSyncAccounts } from '../../hooks';
import { eventColor } from '../../lib/date';
import { durationMinutes, formToInput, initialForm, moveStartDate, withDuration, type EventForm } from '../../lib/eventForm';
import { preselect, targetOptions } from '../../lib/targets';
import { Modal, MultiMemberPicker, Switch } from '../ui';
import { EventDetails } from './EventDetails';
import { TargetPicker } from './TargetPicker';
import { useEventActions } from './useEventActions';

const isEvent = (x: CalendarEvent | EventDraft): x is CalendarEvent => 'id' in x;
const DURATIONS: [number, string][] = [[30, '30 Min'], [60, '1 Std'], [120, '2 Std']];

export function EventModal({ src, onClose }: { src: CalendarEvent | EventDraft; onClose: () => void }) {
  const existing = isEvent(src) ? src : null;
  const { canManage } = useApp();
  const accounts = useSyncAccounts();
  if (existing?.origin === 'holiday') return <EventDetails e={existing} onClose={onClose} note={`${existing.calendarName} · Quelle: openholidaysapi.org (Einstellungen → Kalender)`} />;
  if (existing?.origin === 'birthday') return <EventDetails e={existing} onClose={onClose} note="Geburtstag – Datum ändern unter Einstellungen → Familie → Person." />;
  if (existing && !existing.local && !existing.remote) return <EventDetails e={existing} onClose={onClose} />;
  if (existing?.remote && !canManage) return <EventDetails e={existing} onClose={onClose} note={`Aus „${existing.calendarName}“ – ändern können nur Eltern (am Handy oder hier mit Eltern-Login).`} />;
  const acc = existing?.remote && accounts.data?.find((a) => a.id === existing.remote!.accountId);
  if (acc && acc.provider === 'caldav' && existing!.remote!.recurring) {
    return <EventDetails e={existing!} onClose={onClose} note="Serien aus iCloud bitte in der Kalender-App am iPhone oder Mac ändern." />;
  }
  return <EventEditor existing={existing} src={src} onClose={onClose} />;
}

function EventEditor({ existing, src, onClose }: { existing: CalendarEvent | null; src: CalendarEvent | EventDraft; onClose: () => void }) {
  const { members, me, canManage, settings } = useApp();
  const accounts = useSyncAccounts();
  const [f, setF] = useState<EventForm>(() => initialForm(src, me.memberId));
  const [more, setMore] = useState(Boolean(f.location || f.notes || f.repeat !== 'none'));
  const [askDelete, setAskDelete] = useState(false);
  const [err, setErr] = useState('');
  const set = (p: Partial<EventForm>) => setF((x) => ({ ...x, ...p }));
  const { save, remove, recurring, dayLabel, editing, isRemote } = useEventActions(existing, onClose, setErr);

  // Neuer Termin: in welches Konto? Bei mehreren muss gewaehlt werden.
  // Wand-Display: nur Kompass-Termine (Online-Kalender aendern nur Eltern)
  const options = useMemo(() => (editing ? [] : targetOptions(canManage ? accounts.data ?? [] : [], me.memberId, f.memberIds)), [editing, canManage, accounts.data, me.memberId, f.memberIds]);
  // Eigene Wahl zaehlt; sonst Vorauswahl erst, wenn die Konten geladen sind (sonst wuerde "Nur in Kompass" vorschnell gewaehlt)
  const [chosen, setChosen] = useState<string | null>(null);
  const targetKey = chosen && options.some((o) => o.key === chosen) ? chosen : accounts.isPending ? null : preselect(options);
  const target = options.find((o) => o.key === targetKey);
  const toRemote = isRemote || Boolean(target?.target);

  const submit = () => {
    setErr('');
    const v = formToInput(f);
    if (typeof v === 'string') return setErr(v);
    if (!editing && !target) return setErr('Bitte auswählen, in welchem Kalender der Termin gespeichert wird');
    save.mutate({ v: target?.memberId ? { ...v, memberIds: [target.memberId] } : v, target: target?.target ?? null });
  };
  const minutes = durationMinutes(f);
  const title = editing ? 'Termin bearbeiten' : 'Neuer Termin';

  return (
    <Modal title={title} onClose={onClose} color={eventColor(members, f)}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {recurring && !isRemote && <div className="note"><Repeat size={14} /> Serie ({REPEAT_LABEL[f.repeat]}) – Änderungen gelten für alle Termine.</div>}
        {recurring && isRemote && <div className="note"><Repeat size={14} /> Teil einer Serie – Änderungen gelten nur für diesen Termin.</div>}
        {isRemote && <div className="note"><Cloud size={14} /> Aus „{existing!.calendarName}“ – Änderungen werden dort gespeichert.</div>}
        <div className="field">
          <input autoFocus={!editing} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="Was? z. B. ⚽ Fußball" maxLength={120} aria-label="Titel" />
        </div>
        <TargetPicker options={options} value={targetKey} onChange={setChosen} />
        {!toRemote && <div className="field"><label>Für wen? (mehrere möglich)</label><MultiMemberPicker members={members} value={f.memberIds} onChange={(memberIds) => set({ memberIds })} /></div>}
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

        {!more && <button type="button" className="btn ghost sm" style={{ marginBottom: 12 }} onClick={() => setMore(true)}><ChevronDown size={16} /> {isRemote ? 'Ort, Notiz' : 'Wiederholen, Ort, Notiz'}</button>}
        {more && (
          <>
            {!isRemote && <div className="field-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div className="field"><label>Wiederholen</label>
                <select value={f.repeat} onChange={(e) => set({ repeat: e.target.value as EventForm['repeat'] })}>
                  {REPEATS.map((r) => <option key={r} value={r}>{REPEAT_LABEL[r]}</option>)}
                </select>
              </div>
              {f.repeat !== 'none' && (
                <div className="field"><label>bis (optional)</label><input type="date" value={f.repeatUntil} min={f.date} onChange={(e) => set({ repeatUntil: e.target.value })} /></div>
              )}
            </div>}
            {!toRemote && f.repeat !== 'none' && (
              <label className="row pause-row">
                <span className="grow">In den Schulferien pausieren{!settings.holidays.school && <small className="hint"> – Schulferien in Einstellungen → Familie einschalten</small>}</span>
                <Switch on={f.pauseInHolidays} onChange={(pauseInHolidays) => set({ pauseInHolidays })} label="In den Schulferien pausieren" />
              </label>
            )}
            <div className="field"><input value={f.location} onChange={(e) => set({ location: e.target.value })} placeholder="Ort" maxLength={120} aria-label="Ort" /></div>
            <div className="field"><textarea value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Notiz" maxLength={1000} aria-label="Notiz" /></div>
          </>
        )}

        {err && <div className="note err">{err}</div>}
        {askDelete && recurring ? (
          <div className="note">
            <b>Was soll gelöscht werden?</b>
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" className="btn ghost sm" onClick={() => remove.mutate('one')}>Nur am {dayLabel}</button>
              <button type="button" className="btn danger sm" onClick={() => remove.mutate('series')}>Ganze Serie</button>
              <button type="button" className="btn ghost sm" onClick={() => setAskDelete(false)}>Abbrechen</button>
            </div>
          </div>
        ) : (
          <div className="row sp">
            {editing
              ? <button type="button" className="btn danger" onClick={() => (recurring ? setAskDelete(true) : remove.mutate('series'))}><Trash2 size={18} /> Löschen</button>
              : <span />}
            <div className="row">
              <button type="button" className="btn ghost" onClick={onClose}>Abbrechen</button>
              <button className="btn" type="submit" disabled={save.isPending || remove.isPending}>Speichern</button>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
