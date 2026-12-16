// Sprechzeiten je Wochentag (Nummern): bis zu zwei Zeitfenster und ein kurzer Zusatz („nur Termin“) je Tag.
// Daraus: „bis 11:30 offen“ / „ab 14:00 offen“ / „geschlossen“ und die Anzeige („Mo–Fr 12:15–13:00“).
import { cleanText } from './text.ts';

/** Zeitfenster „HH:MM“–„HH:MM“ */
export type Slot = [string, string];
export interface DayHours {
  slots: Slot[];
  note: string;
}
/** Mo … So (7 Tage) oder leer (= keine Zeiten eingetragen) */
export type Week = DayHours[];

export const DAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
export const DAY_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'] as const;
export const MAX_SLOTS = 2;
export const DAY_NOTE_MAX = 40;

export const emptyWeek = (): Week => DAY_SHORT.map(() => ({ slots: [], note: '' }));
/** Montag = 0 … Sonntag = 6 */
export const dayIndex = (d: Date) => (d.getDay() + 6) % 7;
/** Sa/So: Praxen, Schule & Kita haben zu – Zeiten dort werden weder angezeigt noch gerechnet (Notrufnummern haben keine Zeiten, also keinen Stand) */
export const isWeekend = (i: number) => i >= 5;
/** Nur Mo–Fr (für Anzeige und Stand) */
export const weekdays = (w: Week): Week => w.slice(0, 5);
const short = (i: number) => DAY_SHORT[i] ?? '';
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
/** „08:00“ ⇒ „8:00“ */
export const fmtTime = (t: string) => t.replace(/^0(\d)/, '$1');
export const fmtSlots = (slots: Slot[]) => slots.map(([a, b]) => `${fmtTime(a)}–${fmtTime(b)}`).join(' & ');
export const hasHours = (w: Week) => w.some((d) => d.slots.length > 0 || d.note !== '');

/** Eingabe prüfen: 7 Tage, je höchstens zwei gültige Fenster (Beginn vor Ende, nach Beginn sortiert). Nichts eingetragen ⇒ []. */
export function parseWeek(v: unknown, what: string): Week | string {
  if (v === undefined || v === null || (Array.isArray(v) && v.length === 0)) return [];
  if (!Array.isArray(v) || v.length !== 7) return `${what}: ungültig`;
  const week: Week = [];
  for (const [i, d] of v.entries()) {
    const day = (d ?? {}) as { slots?: unknown; note?: unknown };
    const raw = Array.isArray(day.slots) ? day.slots : [];
    if (raw.length > MAX_SLOTS) return `${what}: höchstens ${MAX_SLOTS} Zeiten je Tag`;
    const slots: Slot[] = [];
    for (const s of raw) {
      if (!Array.isArray(s) || s.length !== 2 || !s.every((t) => typeof t === 'string' && TIME.test(t)))
        return `${what}: Uhrzeit ungültig (${short(i)})`;
      const [a, b] = s as Slot;
      if (mins(a) >= mins(b)) return `${what}: Beginn muss vor dem Ende liegen (${short(i)})`;
      slots.push([a, b]);
    }
    slots.sort((x, y) => mins(x[0]) - mins(y[0]));
    if (slots.length > 1 && mins(slots[1]![0]) < mins(slots[0]![1])) return `${what}: Zeiten überschneiden sich (${short(i)})`;
    week.push({ slots, note: cleanText(day.note, DAY_NOTE_MAX) });
  }
  return hasHours(week) ? week : [];
}

/** `appt`: heute laut Zusatz nur mit Termin („nur Termin“) – dann reicht „offen“ allein nicht, man kann nicht einfach hingehen */
export type OpenStatus = { kind: 'open'; until: string; appt?: true } | { kind: 'later'; from: string; appt?: true } | { kind: 'closed' };
/** Stand zum Zeitpunkt `now` (Ortszeit des Geräts), am Wochenende immer „geschlossen“; ohne Zeiten an Mo–Fr null */
export function openStatus(w: Week, now: Date): OpenStatus | null {
  if (!weekdays(w).some((d) => d.slots.length)) return null;
  const m = now.getHours() * 60 + now.getMinutes();
  const i = dayIndex(now);
  const today = isWeekend(i) ? [] : (w[i]?.slots ?? []);
  const cur = today.find(([a, b]) => mins(a) <= m && m < mins(b));
  const appt = !isWeekend(i) && /termin/i.test(w[i]?.note ?? '') ? ({ appt: true } as const) : {};
  if (cur) return { kind: 'open', until: fmtTime(cur[1]), ...appt };
  const next = today.find(([a]) => mins(a) > m);
  return next ? { kind: 'later', from: fmtTime(next[0]), ...appt } : { kind: 'closed' };
}
export const statusText = (s: OpenStatus) =>
  s.kind === 'closed'
    ? 'geschlossen'
    : s.appt
      ? `${s.kind === 'open' ? `bis ${s.until}` : `ab ${s.from}`} · nur Termin`
      : s.kind === 'open'
        ? `bis ${s.until} offen`
        : `ab ${s.from} offen`;

/** Gleiche Tage hintereinander zusammenfassen: „Mo–Fr 12:15–13:00“; leere Tage und das Wochenende fallen weg */
export function groupWeek(w: Week): { label: string; text: string }[] {
  const out: { from: number; to: number; text: string }[] = [];
  weekdays(w).forEach((d, i) => {
    const text = [fmtSlots(d.slots), d.note].filter(Boolean).join(' · ');
    if (!text) return;
    const last = out.at(-1);
    if (last && last.to === i - 1 && last.text === text) last.to = i;
    else out.push({ from: i, to: i, text });
  });
  return out.map(({ from, to, text }) => ({
    label: from === to ? short(from) : `${short(from)}${to - from > 1 ? '–' : ', '}${short(to)}`,
    text,
  }));
}
