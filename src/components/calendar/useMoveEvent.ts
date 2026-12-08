// Gezogenen Termin speichern – mit „Rückgängig“ (alte Zeit wiederherstellen).
import { useQueryClient } from '@tanstack/react-query';
import type { CalendarEvent, LocalEvent } from '../../../shared/types';
import { api, type EventInput } from '../../api';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { errMsg } from '../settings/common';
import { useUndo } from '../../useUndo';

const input = (e: CalendarEvent, start: Date, end: Date): EventInput => ({
  title: e.title, start: start.toISOString(), end: end.toISOString(), allDay: false, memberIds: e.memberIds,
  location: e.location, notes: e.notes, repeat: 'none', repeatUntil: null,
});

export function useMoveEvent() {
  const qc = useQueryClient();
  const { toast } = useApp();
  const undo = useUndo();
  const refresh = () => qc.invalidateQueries({ queryKey: ['events'] });
  // `checked`: nur mit dem Stand, den der Kalender gerade zeigt – inzwischen woanders geändert ⇒ 409 statt überschreiben.
  // „Rückgängig“ schreibt ohne Stand: der eigene Zug hat ihn ja gerade erneuert.
  const write = (e: CalendarEvent, start: Date, end: Date, checked = false) =>
    e.local ? api.updateEvent(e.local.id, { start: start.toISOString(), end: end.toISOString(), ...(checked ? { baseUpdatedAt: e.local.updatedAt } : {}) })
      : api.updateRemoteEvent(e.remote!, input(e, start, end));
  return async (e: CalendarEvent, start: Date, end: Date) => {
    const before = { start: new Date(e.start), end: new Date(e.end) };
    // sofort an der neuen Stelle zeigen, dann speichern
    qc.setQueriesData<CalendarEvent[]>({ queryKey: ['events'] }, (old) => old?.map((x) => (x.id === e.id ? { ...x, start: start.toISOString(), end: end.toISOString() } : x)));
    try {
      const saved = await write(e, start, end, true);
      // Neuen Stand gleich übernehmen: ein zweiter Zug vor dem Neuladen schickte sonst den alten mit ⇒ Schein-Konflikt (409)
      if (e.local && saved && 'updatedAt' in saved) {
        const local = saved as LocalEvent;
        qc.setQueriesData<CalendarEvent[]>({ queryKey: ['events'] }, (old) => old?.map((x) => (x.id === e.id && x.local ? { ...x, local: { ...x.local, updatedAt: local.updatedAt } } : x)));
      }
      const same = fmt(start, 'yyyy-MM-dd') === fmt(before.start, 'yyyy-MM-dd');
      undo.after(`„${e.title}“ ${same ? 'auf' : 'auf ' + fmt(start, 'EEE') + ','} ${fmt(start, 'HH:mm')}–${fmt(end, 'HH:mm')}`, () => write(e, before.start, before.end).then(refresh));
    } catch (err) {
      // Zurück an die alte Stelle – sonst stünde er ohne Netz dort, wo er nicht gespeichert ist
      qc.setQueriesData<CalendarEvent[]>({ queryKey: ['events'] }, (old) => old?.map((x) => (x.id === e.id ? { ...x, start: e.start, end: e.end } : x)));
      toast({ text: `„${e.title}“ nicht verschoben – ${errMsg(err)}` });
    }
    await refresh();
  };
}
