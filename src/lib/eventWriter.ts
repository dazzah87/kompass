// Termin-Schreiber (Audit J8): ein Termin plus Absicht – speichern, verschieben, löschen, wiederherstellen. Welcher Weg
// (eigener Termin, Online-Konto, neu) gilt, entscheidet nur dieses Modul; Formular, Ziehen und Rückgängig bleiben dünn.
import type { PeopleScope } from '../../shared/eventPeople';
import type { CalendarEvent, EventInput, EventPatch, LocalEvent, RemoteRef, WriteTarget } from '../../shared/types';
import { remoteChanges } from './remoteSave';

/** Was der Schreiber vom Server braucht (in Tests ein Fake) */
export interface EventApi {
  addEvent(e: EventInput, writeId?: string): Promise<unknown>;
  updateEvent(id: string, e: EventPatch): Promise<unknown>;
  deleteEvent(id: string): Promise<unknown>;
  skipOccurrence(id: string, date: string): Promise<unknown>;
  unskipOccurrence(id: string, date: string): Promise<unknown>;
  addRemoteEvent(t: WriteTarget, e: EventInput, writeId?: string): Promise<unknown>;
  updateRemoteEvent(ref: RemoteRef, e: EventInput): Promise<unknown>;
  setRemotePeople(id: string, memberIds: string[], end: string, series?: string, scope?: PeopleScope): Promise<unknown>;
  deleteRemoteEvent(ref: RemoteRef, scope: 'one' | 'series', start: string, allDay: boolean): Promise<unknown>;
}

export type DeleteScope = 'one' | 'series';

/** Termin ⇒ Eingabe (Wiederherstellen, Verschieben bei Online-Terminen). Eigene Termine samt allen Schaltern –
 *  sonst käme ein wiederhergestellter Urlaub/Vorfreude-Termin/Ferien-Serie als normaler Termin zurück. */
export const toInput = (e: CalendarEvent | LocalEvent): EventInput => ({
  title: e.title,
  start: e.start,
  end: e.end,
  allDay: e.allDay,
  memberIds: e.memberIds,
  location: e.location,
  notes: e.notes,
  repeat: 'repeat' in e ? e.repeat : 'none',
  repeatUntil: 'repeatUntil' in e ? e.repeatUntil : null,
  ...('repeat' in e
    ? {
        pauseInHolidays: Boolean(e.pauseInHolidays),
        vacation: Boolean(e.vacation),
        countdown: Boolean(e.countdown),
        schoolFree: Boolean(e.schoolFree),
        reminders: e.reminders ?? null,
      }
    : {}),
});

export function eventWriter(api: EventApi) {
  return {
    /** Speichern aus dem Formular. `base` = Stand beim Öffnen (eigene Termine: 409 statt still überschreiben);
     *  Online-Termin: nur Geändertes an den Anbieter, „Für wen?“ nur in Kompass; neu: in `target` oder in Kompass. */
    async save(
      e: CalendarEvent | null,
      v: EventInput,
      o: { target?: WriteTarget | null; scope?: PeopleScope; base?: string; writeId?: string } = {},
    ): Promise<unknown> {
      if (e?.local) return api.updateEvent(e.local.id, { ...v, ...(o.base ? { baseUpdatedAt: o.base } : {}) });
      if (e?.remote) {
        const todo = remoteChanges(e, v);
        if (todo.google) await api.updateRemoteEvent(e.remote, v);
        // „Ganze Serie“ gewählt: auch unveränderte Personen gelten danach für alle Termine der Serie
        if (todo.people || (o.scope === 'series' && e.series))
          await api.setRemotePeople(e.id, v.memberIds ?? [], v.end, e.series, o.scope ?? 'one');
        return undefined;
      }
      return o.target ? api.addRemoteEvent(o.target, v, o.writeId) : api.addEvent(v, o.writeId);
    },

    /** Gezogen: `checked` = nur mit dem gezeigten Stand (eigene Termine), „Rückgängig“ schreibt ohne */
    move(e: CalendarEvent, start: Date, end: Date, checked = false): Promise<unknown> {
      const s = start.toISOString(),
        en = end.toISOString();
      if (e.local) return api.updateEvent(e.local.id, { start: s, end: en, ...(checked ? { baseUpdatedAt: e.local.updatedAt } : {}) });
      return api.updateRemoteEvent(e.remote!, { ...toInput(e), start: s, end: en, allDay: false });
    },

    /** Löschen (`day` = Tag des Vorkommens bei „nur dieser“) */
    remove(e: CalendarEvent, scope: DeleteScope, day: string): Promise<unknown> {
      if (e.local) return scope === 'one' ? api.skipOccurrence(e.local.id, day) : api.deleteEvent(e.local.id);
      if (e.remote) return api.deleteRemoteEvent(e.remote, scope, e.start, e.allDay);
      return Promise.resolve();
    },

    /** Weg zurück nach dem Löschen – undefined, wo es nicht verlustfrei geht (Online-Serien) */
    restorer(e: CalendarEvent, scope: DeleteScope, day: string): (() => Promise<unknown>) | undefined {
      const { local, remote } = e;
      if (local)
        return () => (scope === 'one' && local.repeat !== 'none' ? api.unskipOccurrence(local.id, day) : api.addEvent(toInput(local)));
      if (remote && !remote.recurring) return () => api.addRemoteEvent(remote, toInput(e));
      return undefined;
    },
  };
}
