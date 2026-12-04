// Gezogenen Termin speichern – mit „Rückgängig“ (alte Zeit wiederherstellen).
import { useQueryClient } from '@tanstack/react-query';
import type { CalendarEvent } from '../../../shared/types';
import { api, type EventInput } from '../../api';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { errMsg } from '../settings/common';
import { useUndo } from '../../useUndo';

/** Darf dieser Termin gezogen werden? Eigene Einzeltermine; Online-Termine nur Eltern und nicht aus Serien. */
export function canDrag(e: CalendarEvent, canManage: boolean): boolean {
  if (e.allDay) return false;
  if (e.local) return e.local.repeat === 'none';
  return Boolean(e.remote && canManage && !e.remote.recurring);
}

const input = (e: CalendarEvent, start: Date, end: Date): EventInput => ({
  title: e.title, start: start.toISOString(), end: end.toISOString(), allDay: false, memberIds: e.memberIds,
  location: e.location, notes: e.notes, repeat: 'none', repeatUntil: null,
});

export function useMoveEvent() {
  const qc = useQueryClient();
  const { toast } = useApp();
  const undo = useUndo();
  const refresh = () => qc.invalidateQueries({ queryKey: ['events'] });
  const write = (e: CalendarEvent, start: Date, end: Date) =>
    e.local ? api.updateEvent(e.local.id, { start: start.toISOString(), end: end.toISOString() }) : api.updateRemoteEvent(e.remote!, input(e, start, end));
  return async (e: CalendarEvent, start: Date, end: Date) => {
    const before = { start: new Date(e.start), end: new Date(e.end) };
    // sofort an der neuen Stelle zeigen, dann speichern
    qc.setQueriesData<CalendarEvent[]>({ queryKey: ['events'] }, (old) => old?.map((x) => (x.id === e.id ? { ...x, start: start.toISOString(), end: end.toISOString() } : x)));
    try {
      await write(e, start, end);
      const same = fmt(start, 'yyyy-MM-dd') === fmt(before.start, 'yyyy-MM-dd');
      undo.after(`„${e.title}“ ${same ? 'auf' : 'auf ' + fmt(start, 'EEE') + ','} ${fmt(start, 'HH:mm')}–${fmt(end, 'HH:mm')}`, () => write(e, before.start, before.end).then(refresh));
    } catch (err) {
      toast({ text: `„${e.title}“ nicht verschoben – ${errMsg(err)}` });
    }
    await refresh();
  };
}
