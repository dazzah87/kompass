// Termin anlegen/bearbeiten: oben das Wichtige (Was, Für wen, Wann), alles Seltene unter „Mehr“.
import { useMemo, useState } from 'react';
import { AlertTriangle, Cloud, Repeat, Trash2 } from 'lucide-react';
import { conflictsFor } from '../../../shared/conflicts';
import { REPEAT_LABEL } from '../../../shared/recurrence';
import type { CalendarEvent } from '../../../shared/types';
import { useApp, type EventDraft } from '../../ctx';
import { useEvents, useSyncAccounts } from '../../hooks';
import { eventColor, eventPeople, fmt } from '../../lib/date';
import { formToInput, initialForm, isMultiDay, type EventForm } from '../../lib/eventForm';
import { preselect, targetOptions } from '../../lib/targets';
import { Modal, MultiMemberPicker } from '../ui';
import { EventMore } from './EventMore';
import { EventWhen } from './EventWhen';
import { TargetPicker } from './TargetPicker';
import { useEventActions } from './useEventActions';

export function EventEditor({ existing, src, onClose }: { existing: CalendarEvent | null; src: CalendarEvent | EventDraft; onClose: () => void }) {
  const { members, me, canManage, settings } = useApp();
  const accounts = useSyncAccounts();
  const [f, setF] = useState<EventForm>(() => initialForm(src, me.memberId));
  const [multiWanted, setMulti] = useState(() => isMultiDay(f));
  const multi = multiWanted || isMultiDay(f);
  const [askDelete, setAskDelete] = useState(false);
  const [err, setErr] = useState('');
  const { save, remove, recurring, dayLabel, editing, isRemote } = useEventActions(existing, onClose, setErr);

  // Neuer Termin: in welches Konto? Bei mehreren muss gewaehlt werden – dann steht die Auswahl oben, sonst unter „Mehr“.
  // Wand-Display: nur Kompass-Termine (Online-Kalender aendern nur Eltern)
  const options = useMemo(() => (editing ? [] : targetOptions(canManage ? accounts.data ?? [] : [], me.memberId, f.memberIds)), [editing, canManage, accounts.data, me.memberId, f.memberIds]);
  const [chosen, setChosen] = useState<string | null>(null);
  const auto = accounts.isPending ? null : preselect(options);
  const targetKey = chosen && options.some((o) => o.key === chosen) ? chosen : auto;
  const target = options.find((o) => o.key === targetKey);
  const toRemote = isRemote || Boolean(target?.target);
  const mustChoose = options.length > 1 && auto === null;
  const targets = { options, value: targetKey, onChange: setChosen };

  // Ueberschneidung mit Terminen derselben Person am selben Tag
  const day = useMemo(() => new Date(`${f.date}T00:00`), [f.date]);
  const dayEvents = useEvents(day, day); // leeres/ungueltiges Datum: laedt nichts (useEvents prueft)
  const draft = formToInput(f);
  const clashes = typeof draft === 'string' || !dayEvents.data ? [] : conflictsFor(draft, dayEvents.data, { id: existing?.id, localId: existing?.local?.id });

  const submit = () => {
    setErr('');
    if (typeof draft === 'string') return setErr(draft);
    if (!editing && !target) return setErr('Bitte auswählen, in welchem Kalender der Termin gespeichert wird');
    save.mutate({ v: target?.memberId ? { ...draft, memberIds: [target.memberId] } : draft, target: target?.target ?? null });
  };

  return (
    <Modal title={editing ? 'Termin bearbeiten' : 'Neuer Termin'} onClose={onClose} color={eventColor(members, f)}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {recurring && !isRemote && <div className="note"><Repeat size={14} /> Serie ({REPEAT_LABEL[f.repeat]}) – Änderungen gelten für alle Termine.</div>}
        {recurring && isRemote && <div className="note"><Repeat size={14} /> Teil einer Serie – Änderungen gelten nur für diesen Termin.</div>}
        {isRemote && <div className="note"><Cloud size={14} /> Aus „{existing!.calendarName}“ – Änderungen werden dort gespeichert.</div>}
        <div className="field">
          <input autoFocus={!editing} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Was? z. B. ⚽ Fußball" maxLength={120} aria-label="Titel" />
        </div>
        {mustChoose && <TargetPicker {...targets} />}
        {!toRemote && <div className="field"><label>Für wen?</label><MultiMemberPicker members={members} value={f.memberIds} onChange={(memberIds) => setF({ ...f, memberIds })} /></div>}
        <EventWhen f={f} setF={setF} multi={multi} />
        {clashes.length > 0 && (
          <div className="note warn" role="status" data-testid="clash">
            <AlertTriangle size={15} /> {clashes.slice(0, 2).map((c) => `${eventPeople(members, c).map((m) => m.name).join(', ')}: „${c.title}“ ${fmt(new Date(c.start), 'HH:mm')}–${fmt(new Date(c.end), 'HH:mm')}`).join(' · ')}
            {clashes.length > 2 && ` · +${clashes.length - 2}`} – zur selben Zeit
          </div>
        )}
        <EventMore f={f} setF={setF} multi={multi} setMulti={setMulti} isRemote={isRemote} toRemote={toRemote}
          schoolHolidays={settings.holidays.school} targets={!mustChoose && options.length > 1 ? targets : undefined} />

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
              <button className="btn" type="submit" disabled={save.isPending}>Speichern</button>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
