// iCal-Text erzeugen (fuer CalDAV/iCloud) – rein und getestet.
import type { EventRepeat } from '../../shared/types.ts';
import { toRRule } from './rrule.ts';
import { vtimezone, wallTime } from './icsZone.ts';

export { wallTime } from './icsZone.ts';

export interface EventWrite {
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
  notes?: string;
  repeat: EventRepeat;
  repeatUntil: string | null;
}

/** Text maskieren (RFC 5545 3.3.11) */
export const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Zeilen > 75 Bytes falten (Fortsetzung beginnt mit Leerzeichen) */
export function fold(line: string): string {
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
    }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const utc = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
const date = (key: string) => key.replace(/-/g, '');

/**
 * Kompletter VCALENDAR mit einem VEVENT. Einzeltermine in UTC; Serien in Ortszeit (TZID),
 * damit "jeden Montag 17:00" auch nach der Zeitumstellung 17:00 bleibt.
 */
export function buildIcs(uid: string, ev: EventWrite, tz: string, now = new Date()): string {
  const rrule = toRRule(ev.repeat, ev.repeatUntil, ev.allDay);
  const zoned = Boolean(rrule) && !ev.allDay;
  const when = (key: 'DTSTART' | 'DTEND', v: string) =>
    ev.allDay ? `${key};VALUE=DATE:${date(v)}` : zoned ? `${key};TZID=${tz}:${wallTime(v, tz)}` : `${key}:${utc(v)}`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kompass//Familien-Dashboard//DE',
    'CALSCALE:GREGORIAN',
    ...(zoned ? vtimezone(tz, new Date(ev.start).getFullYear()) : []),
    'BEGIN:VEVENT',
    `UID:${uid.replace(/[\r\n]/g, '')}`,
    `DTSTAMP:${utc(now.toISOString())}`,
    when('DTSTART', ev.start),
    when('DTEND', ev.end),
    `SUMMARY:${icsText(ev.title)}`,
    ...(ev.location ? [`LOCATION:${icsText(ev.location)}`] : []),
    ...(ev.notes ? [`DESCRIPTION:${icsText(ev.notes)}`] : []),
    ...(rrule ? [`RRULE:${rrule}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Zeilen des Haupt-VEVENT (ohne RECURRENCE-ID) auf oberster Ebene – nicht die eines eingebetteten VALARM */
function mainEvent(lines: string[]): { begin: number; end: number; top: (i: number) => boolean } | null {
  const begin = lines.findIndex(
    (l, i) => l === 'BEGIN:VEVENT' && !lines.slice(i, lines.indexOf('END:VEVENT', i)).some((x) => x.startsWith('RECURRENCE-ID')),
  );
  if (begin < 0) return null;
  const end = lines.indexOf('END:VEVENT', begin);
  const depth: number[] = [];
  let d = 0;
  for (let i = begin + 1; i < end; i++) {
    if (lines[i]!.startsWith('BEGIN:')) d++;
    depth[i] = d;
    if (lines[i]!.startsWith('END:')) d--;
  }
  return { begin, end, top: (i) => depth[i] === 0 && !lines[i]!.startsWith('END:') };
}
const propName = (line: string) => /^[^:;]+/.exec(line)?.[0]?.toUpperCase() ?? '';
const unfoldLines = (ics: string) => ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
const unescapeText = (s: string) => s.replace(/\\([\\;,nN])/g, (_m, c: string) => (c === 'n' || c === 'N' ? '\n' : c));

/** Notiz (DESCRIPTION) des Haupttermins lesen – damit sie im Formular steht und beim Ändern erhalten bleibt */
export function icsNotes(ics: string): string | undefined {
  const lines = unfoldLines(ics);
  const ev = mainEvent(lines);
  if (!ev) return undefined;
  for (let i = ev.begin + 1; i < ev.end; i++) {
    if (ev.top(i) && propName(lines[i]!) === 'DESCRIPTION') return unescapeText(lines[i]!.slice(lines[i]!.indexOf(':') + 1)) || undefined;
  }
  return undefined;
}

/**
 * Bestehenden Einzeltermin ändern: nur Zeit, Titel, Ort und Notiz ersetzen. Alles andere (Erinnerungen/VALARM,
 * Teilnehmer, Links, Kategorien, …) bleibt stehen – ein komplett neu erzeugtes iCal löschte das beim Verschieben.
 * `notes` undefined ⇒ Notiz unverändert lassen. Kein Haupttermin gefunden ⇒ null (dann neu erzeugen).
 */
export function patchIcs(ics: string, ev: EventWrite, now = new Date()): string | null {
  const lines = unfoldLines(ics);
  const m = mainEvent(lines);
  if (!m) return null;
  const replace = new Set([
    'DTSTART',
    'DTEND',
    'DURATION',
    'SUMMARY',
    'LOCATION',
    'DTSTAMP',
    ...(ev.notes !== undefined ? ['DESCRIPTION'] : []),
  ]);
  const kept: string[] = [];
  for (let i = m.begin + 1; i < m.end; i++) {
    const l = lines[i]!;
    if (!m.top(i)) {
      kept.push(l);
      continue;
    }
    const name = propName(l);
    if (replace.has(name)) continue;
    const seq = name === 'SEQUENCE' ? /:(\d+)$/.exec(l) : null;
    kept.push(seq ? `SEQUENCE:${Number(seq[1]) + 1}` : l);
  }
  const when = (key: 'DTSTART' | 'DTEND', v: string) => (ev.allDay ? `${key};VALUE=DATE:${date(v)}` : `${key}:${utc(v)}`);
  const fresh = [
    `DTSTAMP:${utc(now.toISOString())}`,
    when('DTSTART', ev.start),
    when('DTEND', ev.end),
    `SUMMARY:${icsText(ev.title)}`,
    ...(ev.location ? [`LOCATION:${icsText(ev.location)}`] : []),
    ...(ev.notes ? [`DESCRIPTION:${icsText(ev.notes)}`] : []),
  ];
  const out = [...lines.slice(0, m.begin + 1), ...fresh, ...kept, ...lines.slice(m.end)].filter((l) => l !== '');
  return out.map(fold).join('\r\n') + '\r\n';
}

/** Ein Vorkommen einer Serie ausschliessen: EXDATE passend zur DTSTART-Form der Serie einfuegen. */
export function addExdate(ics: string, occurrenceStart: string, allDay: boolean): string {
  const lines = unfoldLines(ics);
  const m = mainEvent(lines);
  if (!m) throw new Error('Serie nicht gefunden');
  const endIdx = m.end;
  const dtstart = lines.slice(m.begin, endIdx).find((l) => l.startsWith('DTSTART')) ?? '';
  const tzid = /TZID=([^:;]+)/.exec(dtstart)?.[1];
  const ex =
    allDay || dtstart.includes('VALUE=DATE')
      ? `EXDATE;VALUE=DATE:${date(occurrenceStart.slice(0, 10))}`
      : tzid
        ? `EXDATE;TZID=${tzid}:${wallTime(occurrenceStart, tzid)}`
        : `EXDATE:${utc(occurrenceStart)}`;
  lines.splice(endIdx, 0, ex);
  return lines.map(fold).join('\r\n');
}
