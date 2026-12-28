// Termin anlegen/bearbeiten: oben das Wichtige (Was, Für wen, Wann), alles Seltene unter „Mehr“.
import { TitleField } from '../TitleField';
import { useMemo, useState } from 'react';
import { Cloud, Repeat, Trash2 } from 'lucide-react';
import { kidDayOn } from '../../../shared/features';
import { REPEAT_LABEL } from '../../../shared/recurrence';
import type { CalendarEvent } from '../../../shared/types';
import { useApp, type EventDraft } from '../../ctx';
import { useSyncAccounts } from '../../hooks';
import { eventColor } from '../../lib/date';
import { formToInput, initialForm, isMultiDay, type EventForm } from '../../lib/eventForm';
import { preselect, targetOptions } from '../../lib/targets';
import { Modal, MultiMemberPicker, FieldGroup } from '../ui';
import { ClashNote } from './ClashNote';
import { ReminderNote } from './ReminderNote';
import { EventMore } from './EventMore';
import { EventWhen } from './EventWhen';
import { TargetPicker } from './TargetPicker';
import { SeriesScope } from './PeopleChoice';
import { RideChoice, drivers } from './RideChoice';
import { TemplateChips } from './TemplateChips';
import { applyTemplate } from '../../lib/eventTemplate';
import type { PeopleScope } from '../../../shared/eventPeople';
import { useEventActions } from './useEventActions';

export function EventEditor({
  existing,
  src,
  onClose,
}: {
  existing: CalendarEvent | null;
  src: CalendarEvent | EventDraft;
  onClose: () => void;
}) {
  const { members, me, canManage, settings } = useApp();
  const accounts = useSyncAccounts();
  const [f, setF] = useState<EventForm>(() => initialForm(src, me.memberId));
  const [multiWanted, setMulti] = useState(() => isMultiDay(f));
  const multi = multiWanted || isMultiDay(f);
  const [askDelete, setAskDelete] = useState(false);
  const [err, setErr] = useState('');
  const [noTitle, setNoTitle] = useState(0);
  const [peopleScope, setPeopleScope] = useState<PeopleScope>(existing?.peopleScope ?? 'one');
  const { save, remove, recurring, dayLabel, editing, isRemote } = useEventActions(existing, onClose, setErr);

  // Neuer Termin: in welches Konto? Bei mehreren muss gewaehlt werden – dann steht die Auswahl oben, sonst unter „Mehr“.
  // Wand-Display: nur Kompass-Termine (Online-Kalender aendern nur Eltern)
  const options = useMemo(
    () => (editing ? [] : targetOptions(canManage ? (accounts.data ?? []) : [], me.memberId, f.memberIds)),
    [editing, canManage, accounts.data, me.memberId, f.memberIds],
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const auto = accounts.isPending ? null : preselect(options);
  const targetKey = chosen && options.some((o) => o.key === chosen) ? chosen : auto;
  const target = options.find((o) => o.key === targetKey);
  const toRemote = isRemote || Boolean(target?.target);
  const mustChoose = options.length > 1 && auto === null;
  const targets = { options, value: targetKey, onChange: setChosen };

  const draft = formToInput(f);
  // „Wer fährt?“ erst bei gespeicherten Terminen mit Kind (speichert sofort, unabhängig von „Speichern“)
  const adults = existing ? drivers(existing, members) : [];

  const submit = () => {
    setErr('');
    if (!f.title.trim()) return setNoTitle((n) => n + 1);
    if (typeof draft === 'string') return setErr(draft);
    if (!editing && !target) return setErr('Bitte auswählen, in welchem Kalender der Termin gespeichert wird');
    save.mutate({
      v: target?.memberId ? { ...draft, memberIds: [target.memberId] } : draft,
      target: target?.target ?? null,
      scope: peopleScope,
    });
  };

  return (
    <Modal title={editing ? 'Termin bearbeiten' : 'Neuer Termin'} onClose={onClose} color={eventColor(members, f)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {recurring && !isRemote && (
          <div className="note">
            <Repeat size={14} /> Serie ({REPEAT_LABEL[f.repeat]}) – Änderungen gelten für alle Termine.
          </div>
        )}
        {recurring && isRemote && (
          <div className="note">
            <Repeat size={14} /> Teil einer Serie – Änderungen gelten nur für diesen Termin, „Für wen?“ wahlweise für alle.
          </div>
        )}
        {isRemote && (
          <div className="note">
            <Cloud size={14} /> Aus „{existing!.calendarName}“ – Änderungen werden dort gespeichert.
          </div>
        )}
        {isRemote && <ReminderNote e={existing!} />}
        <TitleField
          autoFocus={!editing}
          value={f.title}
          onChange={(title) => setF({ ...f, title })}
          placeholder="Was? z. B. ⚽ Fußball"
          tries={noTitle}
        />
        {!editing && <TemplateChips query={f.title} onPick={(t) => setF(applyTemplate(f, t))} />}
        {mustChoose && <TargetPicker {...targets} />}
        {(!toRemote || isRemote) && (
          <FieldGroup label={isRemote ? 'Für wen? (nur in Kompass)' : 'Für wen?'}>
            <MultiMemberPicker members={members} value={f.memberIds} onChange={(memberIds) => setF({ ...f, memberIds })} />
            {isRemote && existing?.series && <SeriesScope value={peopleScope} onChange={setPeopleScope} />}
          </FieldGroup>
        )}
        <EventWhen f={f} setF={setF} multi={multi} />
        <ClashNote slot={typeof draft === 'string' ? null : draft} ignore={{ id: existing?.id, localId: existing?.local?.id }} />
        {existing && adults.length > 0 && <RideChoice e={existing} adults={adults} />}
        <EventMore
          f={f}
          setF={setF}
          multi={multi}
          setMulti={setMulti}
          isRemote={isRemote}
          toRemote={toRemote}
          schoolHolidays={settings.holidays.school}
          vacations={settings.features.vacation}
          joy={kidDayOn(settings) && settings.todos.countdown}
          school={settings.features.school}
          targets={!mustChoose && options.length > 1 ? targets : undefined}
        />

        {err && (
          <div className="note err" role="alert">
            {err}
          </div>
        )}
        {askDelete && recurring ? (
          <div className="note">
            <b>Was soll gelöscht werden?</b>
            <div className="row u-mt-4">
              <button type="button" className="btn ghost sm" onClick={() => remove.mutate('one')}>
                Nur am {dayLabel}
              </button>
              <button type="button" className="btn danger sm" onClick={() => remove.mutate('series')}>
                Ganze Serie
              </button>
              <button type="button" className="btn ghost sm" onClick={() => setAskDelete(false)}>
                Abbrechen
              </button>
            </div>
          </div>
        ) : (
          <div className="row sp form-acts">
            {editing ? (
              <button type="button" className="btn danger" onClick={() => (recurring ? setAskDelete(true) : remove.mutate('series'))}>
                <Trash2 size={20} /> Löschen
              </button>
            ) : (
              <span />
            )}
            <div className="row">
              <button type="button" className="btn ghost" onClick={onClose}>
                Abbrechen
              </button>
              <button className="btn" type="submit" disabled={save.isPending}>
                Speichern
              </button>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
