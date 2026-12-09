import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ensureParent } from '../../lib/pinGate';
import { parseISO } from 'date-fns';
import type { CalendarEvent, WriteTarget } from '../../../shared/types';
import { api, ApiError, type EventInput } from '../../api';
import { useApp } from '../../ctx';
import { eventKeys } from '../../lib/undo';
import { useUndo } from '../../useUndo';
import { useTapGuard } from '../../hooks/taps';
import { dayKey, fmt } from '../../lib/date';
import { errMsg } from '../settings/common';
import { remoteChanges } from '../../lib/remoteSave';
import type { PeopleScope } from '../../../shared/eventPeople';

export type DeleteScope = 'one' | 'series';
/** Nach 409 (anderes Gerät war schneller) unter der Meldung des Servers */
export const OVERWRITE_HINT = 'Nochmal „Speichern“ ersetzt diese Änderung durch deine.';

/** Online-Termin: nur Geändertes an den Anbieter, „Für wen?“ nur in Kompass */
async function saveRemote(e: CalendarEvent, v: EventInput, scope: PeopleScope) {
  const todo = remoteChanges(e, v);
  if (todo.google) await api.updateRemoteEvent(e.remote!, v);
  // „Ganze Serie“ gewählt: auch unveränderte Personen gelten danach für alle Termine der Serie
  if (todo.people || (scope === 'series' && e.series)) await api.setRemotePeople(e.id, v.memberIds ?? [], v.end, e.series, scope);
}

/** Geloeschten Termin wieder in API-Daten umwandeln (Rueckgaengig, wenn schon endgueltig geloescht) */
const toInput = (e: CalendarEvent | NonNullable<CalendarEvent['local']>): EventInput => ({
  title: e.title, start: e.start, end: e.end, allDay: e.allDay, memberIds: e.memberIds, location: e.location, notes: e.notes,
  repeat: 'repeat' in e ? e.repeat : 'none', repeatUntil: 'repeatUntil' in e ? e.repeatUntil : null,
  // sonst käme ein wiederhergestellter Urlaub/Vorfreude-Termin/Ferien-Serie als normaler Termin zurück
  ...('repeat' in e ? { pauseInHolidays: Boolean(e.pauseInHolidays), vacation: Boolean(e.vacation), countdown: Boolean(e.countdown), schoolFree: Boolean(e.schoolFree), reminders: e.reminders ?? null } : {}),
});

/** Speichern/Loeschen fuer eigene Termine (Kompass) und synchronisierte (Google, Outlook, iCloud). */
export function useEventActions(existing: CalendarEvent | null, onClose: () => void, setErr: (s: string) => void) {
  const { toast, me } = useApp();
  const qc = useQueryClient();
  const local = existing?.local;
  const remote = existing?.remote;
  const refresh = () => qc.invalidateQueries({ queryKey: ['events'] });
  const done = () => { void refresh(); onClose(); };
  const day = existing ? dayKey(parseISO(existing.start)) : '';
  const dayLabel = day ? fmt(parseISO(day), 'd. MMMM') : '';

  // Ein Schlüssel je geöffnetem Formular: nochmal „Speichern“ nach Zeitüberschreitung legt keinen zweiten Termin an.
  // getRandomValues statt randomUUID – geht auch ohne https (Wand-iPad im Heimnetz).
  const [writeId] = useState(() => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
  const guard = useTapGuard();
  // Stand beim Öffnen: hat ein anderes Gerät den Termin inzwischen geändert, meldet der Server 409.
  // Ein zweites „Speichern“ danach überschreibt bewusst (ohne Stand).
  const [base, setBase] = useState(local?.updatedAt);
  const saving = useMutation({
    mutationFn: ({ v, target, scope = 'one' }: { v: EventInput; target: WriteTarget | null; scope?: PeopleScope }): Promise<unknown> =>
      local ? api.updateEvent(local.id, { ...v, ...(base ? { baseUpdatedAt: base } : {}) })
        : remote ? saveRemote(existing!, v, scope)
          : target ? api.addRemoteEvent(target, v, writeId) : api.addEvent(v),
    onSuccess: (r) => {
      // Server hat den Urlaub mit einem vorhandenen über dieselben Tage zusammengelegt
      const j = r as { joined?: boolean; title?: string } | null;
      if (j?.joined) toast({ text: `Zum vorhandenen Urlaub dazugelegt – jetzt „${j.title}“` });
      done();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) { setBase(undefined); void refresh(); setErr(`${e.message} ${OVERWRITE_HINT}`); } else setErr(errMsg(e));
    },
    onSettled: () => guard.release('save'),
  });
  // Doppel-Tipp sofort abfangen: `isPending` greift erst beim nächsten Zeichnen – zwei schnelle Tipps schickten sonst zweimal
  type SaveArgs = Parameters<typeof saving.mutate>[0];
  const save = { isPending: saving.isPending, mutate: (a: SaveArgs) => { if (guard.take('save')) saving.mutate(a); } };

  const undo = useUndo();
  /** Loeschen mit echtem Rueckgaengig: sofort ausgeblendet, nach 6 s geloescht – auch Serien in Online-Kalendern */
  const remove = {
    mutate: async (scope: DeleteScope) => {
      // Wand-iPad: Eltern-PIN jetzt fragen – das Löschen selbst kommt erst nach der „Rückgängig“-Frist beim Server an
      if (!(await ensureParent(me.role === 'display'))) return;
      const e = existing!;
      const keys = eventKeys(e);
      const series = local ? local.repeat !== 'none' : Boolean(remote?.recurring);
      const text = !series ? `„${e.title}“ gelöscht` : scope === 'one' ? `„${e.title}“ am ${dayLabel} gelöscht` : `Serie „${e.title}“ gelöscht`;
      const commit = async () => {
        try {
          if (local) await (scope === 'one' ? api.skipOccurrence(local.id, day) : api.deleteEvent(local.id));
          else if (remote) await api.deleteRemoteEvent(remote, scope, e.start, e.allDay);
        } catch (err) {
          toast({ text: `„${e.title}“ konnte nicht gelöscht werden – ${errMsg(err)}` });
        }
        await refresh();
      };
      // Falls schon endgueltig geloescht: Vorkommen wieder einblenden bzw. neu anlegen (Online-Serien gehen nicht verlustfrei)
      const restore = local ? () => (scope === 'one' && series ? api.unskipOccurrence(local.id, day) : api.addEvent(toInput(local))).then(refresh)
        : remote && !remote.recurring ? () => api.addRemoteEvent(remote, toInput(e)).then(refresh) : undefined;
      undo.later(scope === 'series' ? keys.series : keys.one, text, commit, restore);
      onClose();
    },
  };

  const recurring = Boolean(local ? local.repeat !== 'none' : remote?.recurring);
  return { save, remove, recurring, dayLabel, editing: Boolean(local || remote), isRemote: Boolean(remote) };
}
