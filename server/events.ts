// Pruefung eigener Termine (rein, ohne HTTP) – von routes/events.ts genutzt und direkt getestet.
import { isDateKey as isKey } from '../shared/dates.ts';
import { parseEventReminders } from '../shared/eventReminders.ts';
import { REPEATS } from '../shared/recurrence.ts';
import type { EventRepeat, LocalEvent } from '../shared/types.ts';
import { getDb } from './store.ts';
import { cleanText } from '../shared/text.ts';
import { localDay } from '../shared/zone.ts';
import { TZ } from './config.ts';

/** Längste Notiz eines Termins (längere Beschreibungen aus Online-Kalendern werden gekürzt angezeigt) */
export const NOTES_MAX = 1000;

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

type Flag = 'allDay' | 'pauseInHolidays' | 'vacation' | 'countdown' | 'schoolFree';
/** Ja/Nein-Feld: aus der Eingabe, wenn es ein echter Wahrheitswert ist, sonst wie bisher (Standard: nein) */
const flag = (b: Record<string, unknown>, prev: LocalEvent | undefined, key: Flag): boolean =>
  typeof b[key] === 'boolean' ? (b[key] as boolean) : (prev?.[key] ?? false);
/** Textfeld: aus der Eingabe (bereinigt), sonst wie bisher; leer ⇒ weglassen */
const optText = (v: unknown, prev: string | undefined, max: number, multiline = false) =>
  (v !== undefined ? text(v, max, multiline) : prev) || undefined;
/** true ⇒ true, sonst Feld weglassen (hält db.json klein) */
const onlyTrue = (v: boolean) => (v ? true : undefined);

/** Fehlertext für Beginn/Ende, sonst null */
function timeError(allDay: boolean, start: unknown, end: unknown): string | null {
  if (allDay) {
    if (!isKey(start) || !isKey(end) || end <= start) return 'Datum ungültig (Ende exklusiv, nach Start)';
    return Date.parse(end) - Date.parse(start) > 62 * DAY ? 'Maximal 2 Monate' : null;
  }
  const s = Date.parse(String(start));
  const e = Date.parse(String(end));
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return 'Zeit ungültig (Ende nach Start)';
  return e - s > 14 * DAY ? 'Maximal 14 Tage, sonst ganztägig' : null;
}

/** Prüft einen neuen oder geänderten Termin vollständig – die Eingabe gilt als ungeprüft, egal welcher Typ draufsteht.
 *  Fehlende Felder werden aus `prev` übernommen. */
export function parseEvent(input: object, prev?: LocalEvent): Result {
  const b = input as Record<string, unknown>;
  const title = b.title !== undefined ? text(b.title, 120) : (prev?.title ?? '');
  if (!title) return { ok: false, error: 'Titel erforderlich' };
  const allDay = flag(b, prev, 'allDay');
  const start = b.start ?? prev?.start;
  const end = b.end ?? prev?.end;
  const bad = timeError(allDay, start, end);
  if (bad) return { ok: false, error: bad };
  const repeat = (b.repeat !== undefined ? b.repeat : (prev?.repeat ?? 'none')) as EventRepeat;
  if (!REPEATS.includes(repeat)) return { ok: false, error: 'Wiederholung ungültig' };
  const until = b.repeatUntil !== undefined ? b.repeatUntil : (prev?.repeatUntil ?? null);
  const startDay = dayOf(String(start), allDay);
  if (until !== null && (!isKey(until) || until < startDay)) return { ok: false, error: '„Wiederholen bis“ muss nach dem Beginn liegen' };

  return {
    ok: true,
    v: {
      title,
      allDay,
      start: allDay ? String(start) : new Date(String(start)).toISOString(),
      end: allDay ? String(end) : new Date(String(end)).toISOString(),
      location: optText(b.location, prev?.location, 120),
      notes: optText(b.notes, prev?.notes, NOTES_MAX, true),
      memberIds: members(b, prev?.memberIds ?? []),
      repeat,
      repeatUntil: repeat === 'none' ? null : (until as string | null),
      // Ausnahmen sind Tage: nur bei anderem Starttag oder Rhythmus verwerfen – eine neue Uhrzeit behält sie
      skip: prev && dayOf(prev.start, prev.allDay) === startDay && prev.repeat === repeat ? prev.skip : [],
      pauseInHolidays: onlyTrue(repeat !== 'none' && flag(b, prev, 'pauseInHolidays')),
      vacation: onlyTrue(flag(b, prev, 'vacation')),
      countdown: onlyTrue(flag(b, prev, 'countdown')),
      // nur ganztägig: ein Termin mit Uhrzeit (Arzt um 10) macht den Tag nicht schulfrei
      schoolFree: onlyTrue(allDay && flag(b, prev, 'schoolFree')),
      // null = wieder „wie eingestellt“; fehlt = wie bisher
      reminders: parseEventReminders(b.reminders !== undefined ? b.reminders : prev?.reminders, allDay),
    },
  };
}
