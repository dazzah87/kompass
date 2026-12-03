import { useMutation, useQueryClient } from '@tanstack/react-query';
import { parseISO } from 'date-fns';
import type { CalendarEvent, LocalEvent, WriteTarget } from '../../../shared/types';
import { api, type EventInput } from '../../api';
import { useApp, type Toast } from '../../ctx';
import { dayKey, fmt } from '../../lib/date';
import { errMsg } from '../settings/common';

export type DeleteScope = 'one' | 'series';

/** Gespeicherten Termin wieder in API-Daten umwandeln (fuer "Rueckgaengig") */
const toInput = (e: CalendarEvent | LocalEvent): EventInput => ({
  title: e.title, start: e.start, end: e.end, allDay: e.allDay, memberIds: e.memberIds, location: e.location, notes: e.notes,
  repeat: 'repeat' in e ? e.repeat : 'none', repeatUntil: 'repeatUntil' in e ? e.repeatUntil : null,
});

/** Speichern/Loeschen fuer eigene Termine (Kompass) und synchronisierte (Google, Outlook, iCloud). */
export function useEventActions(existing: CalendarEvent | null, onClose: () => void, setErr: (s: string) => void) {
  const { toast } = useApp();
  const qc = useQueryClient();
  const local = existing?.local;
  const remote = existing?.remote;
  const refresh = () => qc.invalidateQueries({ queryKey: ['events'] });
  const done = () => { void refresh(); onClose(); };
  const day = existing ? dayKey(parseISO(existing.start)) : '';
  const dayLabel = day ? fmt(parseISO(day), 'd. MMMM') : '';

  const save = useMutation({
    mutationFn: ({ v, target }: { v: EventInput; target: WriteTarget | null }) =>
      local ? api.updateEvent(local.id, v)
        : remote ? api.updateRemoteEvent(remote, v)
          : target ? api.addRemoteEvent(target, v) : api.addEvent(v),
    onSuccess: done,
    onError: (e) => setErr(errMsg(e)),
  });

  const undoFor = (scope: DeleteScope): Toast => {
    const title = existing!.title;
    if (local && scope === 'one') return { text: `Termin am ${dayLabel} entfällt`, undo: () => void api.unskipOccurrence(local.id, day).then(refresh) };
    if (local) return { text: `„${title}“ gelöscht`, undo: () => void api.addEvent(toInput(local)).then(refresh) };
    // Einzeltermine im Online-Kalender lassen sich neu anlegen; Serien dort nicht verlustfrei
    if (remote && !remote.recurring) return { text: `„${title}“ gelöscht`, undo: () => void api.addRemoteEvent(remote, toInput(existing!)).then(refresh) };
    return { text: scope === 'one' ? `„${title}“ am ${dayLabel} gelöscht` : `Serie „${title}“ gelöscht` };
  };

  const remove = useMutation({
    mutationFn: async (scope: DeleteScope) => {
      if (local) await (scope === 'one' ? api.skipOccurrence(local.id, day) : api.deleteEvent(local.id));
      else if (remote) await api.deleteRemoteEvent(remote, scope, existing!.start, existing!.allDay);
    },
    onSuccess: (_r, scope) => { done(); toast(undoFor(scope)); },
    onError: (e) => setErr(errMsg(e)),
  });

  const recurring = Boolean(local ? local.repeat !== 'none' : remote?.recurring);
  return { save, remove, recurring, dayLabel, editing: Boolean(local || remote), isRemote: Boolean(remote) };
}
