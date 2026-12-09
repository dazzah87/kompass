// Pruefung eigener Termine (rein, ohne HTTP) – von routes/events.ts genutzt und direkt getestet.
import { isDateKey as isKey } from '../shared/dates.ts';
import { parseEventReminders } from '../shared/eventReminders.ts';
import { REPEATS } from '../shared/recurrence.ts';
import type { EventRepeat, LocalEvent } from '../shared/types.ts';
import { getDb } from './store.ts';
import { cleanText } from '../shared/text.ts';
import { localDay } from '../shared/zone.ts';
import { TZ } from './config.ts';

export type EventFields = Omit<LocalEvent, 'id' | 'createdBy' | 'updatedAt'>;
type Result = { ok: true; v: EventFields } | { ok: false; error: string };

const text = (v: unknown, max: number, multiline = false) => cleanText(v, max, multiline);
const DAY = 86400_000;
/** Tag in Ortszeit: die ISO-Zeit steht in UTC (Mo 00:30 in Berlin = So 23:30Z) */
const dayOf = (start: string, allDay: boolean) => (allDay ? start.slice(0, 10) : localDay(Date.parse(start), TZ));

/** Nur existierende Personen, ohne Doppelte. Akzeptiert auch das alte Feld `memberId`. */
function members(b: Record<string, unknown>, prev: string[]): string[] {
  const raw = Array.isArray(b.memberIds) ? b.memberIds : b.memberId !== undefined ? [b.memberId] : undefined;
  if (raw === undefined) return prev;
  const known = new Set(getDb().members.map((m) => m.id));
  return [...new Set(raw.filter((id): id is string => typeof id === 'string' && known.has(id)))].slice(0, 10);
}

/** Prueft einen neuen oder geaenderten Termin. Fehlende Felder werden aus `prev` uebernommen. */
/** Prüft einen Termin vollständig – die Eingabe gilt als ungeprüft, egal welcher Typ draufsteht */
export function parseEvent(input: object, prev?: LocalEvent): Result {
  const b = input as Record<string, unknown>;
  const title = b.title !== undefined ? text(b.title, 120) : prev?.title ?? '';
  if (!title) return { ok: false, error: 'Titel erforderlich' };
  const allDay = typeof b.allDay === 'boolean' ? b.allDay : prev?.allDay ?? false;
  const start = b.start ?? prev?.start;
  const end = b.end ?? prev?.end;
  if (allDay) {
    if (!isKey(start) || !isKey(end) || end <= start) return { ok: false, error: 'Datum ungültig (Ende exklusiv, nach Start)' };
    if (Date.parse(end) - Date.parse(start) > 62 * DAY) return { ok: false, error: 'Maximal 2 Monate' };
  } else {
    const s = Date.parse(String(start));
    const e = Date.parse(String(end));
    if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return { ok: false, error: 'Zeit ungültig (Ende nach Start)' };
    if (e - s > 14 * DAY) return { ok: false, error: 'Maximal 14 Tage, sonst ganztägig' };
  }
  const repeat = (b.repeat !== undefined ? b.repeat : prev?.repeat ?? 'none') as EventRepeat;
  if (!REPEATS.includes(repeat)) return { ok: false, error: 'Wiederholung ungültig' };
  const until = b.repeatUntil !== undefined ? b.repeatUntil : prev?.repeatUntil ?? null;
  const startDay = dayOf(String(start), allDay);
  if (until !== null && (!isKey(until) || until < startDay)) return { ok: false, error: '„Wiederholen bis“ muss nach dem Beginn liegen' };

  return {
    ok: true,
    v: {
      title, allDay,
      start: allDay ? String(start) : new Date(String(start)).toISOString(),
      end: allDay ? String(end) : new Date(String(end)).toISOString(),
      location: (b.location !== undefined ? text(b.location, 120) : prev?.location) || undefined,
      notes: (b.notes !== undefined ? text(b.notes, 1000, true) : prev?.notes) || undefined,
      memberIds: members(b, prev?.memberIds ?? []),
      repeat,
      repeatUntil: repeat === 'none' ? null : (until as string | null),
      // Ausnahmen sind Tage: nur bei anderem Starttag oder Rhythmus verwerfen – eine neue Uhrzeit behält sie
      skip: prev && dayOf(prev.start, prev.allDay) === startDay && prev.repeat === repeat ? prev.skip : [],
      pauseInHolidays: repeat !== 'none' && (typeof b.pauseInHolidays === 'boolean' ? b.pauseInHolidays : prev?.pauseInHolidays ?? false) ? true : undefined,
      vacation: (typeof b.vacation === 'boolean' ? b.vacation : prev?.vacation ?? false) ? true : undefined,
      countdown: (typeof b.countdown === 'boolean' ? b.countdown : prev?.countdown ?? false) ? true : undefined,
      // nur ganztägig: ein Termin mit Uhrzeit (Arzt um 10) macht den Tag nicht schulfrei
      schoolFree: allDay && (typeof b.schoolFree === 'boolean' ? b.schoolFree : prev?.schoolFree ?? false) ? true : undefined,
      // null = wieder „wie eingestellt“; fehlt = wie bisher
      reminders: parseEventReminders(b.reminders !== undefined ? b.reminders : prev?.reminders, allDay),
    },
  };
}

