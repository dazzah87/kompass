// Gezogenen Termin speichern – mit „Rückgängig“ (alte Zeit wiederherstellen).
import { useQueryClient } from '@tanstack/react-query';
import type { CalendarEvent, LocalEvent } from '../../../shared/types';
import { api } from '../../api';
import { eventWriter } from '../../lib/eventWriter';
import { patchCachedEvent } from '../../lib/eventCache';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { errMsg } from '../../lib/mutationErrors';
import { useUndo } from '../../useUndo';

const writer = eventWriter(api);

export function useMoveEvent() {
  const qc = useQueryClient();
  const { toast } = useApp();
  const undo = useUndo();
  const refresh = () => qc.invalidateQueries({ queryKey: ['events'] });
  // `checked`: nur mit dem Stand, den der Kalender gerade zeigt – inzwischen woanders geändert ⇒ 409 statt überschreiben.
  // „Rückgängig“ schreibt ohne Stand: der eigene Zug hat ihn ja gerade erneuert.
  const write = writer.move;
  return async (e: CalendarEvent, start: Date, end: Date) => {
    const before = { start: new Date(e.start), end: new Date(e.end) };
    // sofort an der neuen Stelle zeigen, dann speichern
    // (ohne die Ladezeit der Zeiträume zu erneuern – die braucht der Ausfall-Stand, lib/eventCache.ts)
    patchCachedEvent(qc, e.id, (x) => ({ ...x, start: start.toISOString(), end: end.toISOString() }));
    try {
      const saved = (await write(e, start, end, true)) as Partial<LocalEvent> | null | undefined;
      // Neuen Stand gleich übernehmen: ein zweiter Zug vor dem Neuladen schickte sonst den alten mit ⇒ Schein-Konflikt (409)
      if (e.local && saved?.updatedAt) {
        const local = saved as LocalEvent;
        patchCachedEvent(qc, e.id, (x) => (x.local ? { ...x, local: { ...x.local, updatedAt: local.updatedAt } } : x));
      }
      const same = fmt(start, 'yyyy-MM-dd') === fmt(before.start, 'yyyy-MM-dd');
      undo.after(`„${e.title}“ ${same ? 'auf' : 'auf ' + fmt(start, 'EEE') + ','} ${fmt(start, 'HH:mm')}–${fmt(end, 'HH:mm')}`, () =>
        write(e, before.start, before.end).then(refresh),
      );
    } catch (err) {
      // Zurück an die alte Stelle – sonst stünde er ohne Netz dort, wo er nicht gespeichert ist
      patchCachedEvent(qc, e.id, (x) => ({ ...x, start: e.start, end: e.end }));
      toast({ text: `„${e.title}“ nicht verschoben – ${errMsg(err)}` });
    }
    await refresh();
  };
}
