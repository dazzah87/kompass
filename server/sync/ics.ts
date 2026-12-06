// iCal-Text erzeugen (fuer CalDAV/iCloud) – rein und getestet.
import type { EventRepeat } from '../../shared/types.ts';
import { toRRule } from './rrule.ts';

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
    if (Buffer.byteLength(cur + ch) > (out.length ? 74 : 75)) { out.push(cur); cur = ''; }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const date = (key: string) => key.replace(/-/g, '');

/** Wandzeit in der Zeitzone, z. B. 20261204T090000 */
export function wallTime(iso: string, tz: string): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}${p.month}${p.day}T${p.hour}${p.minute}${p.second}`;
}

/** Zeitzonen-Definition nach EU-Regel (letzter So im Maerz/Oktober). Fuer Zonen ohne Sommerzeit nur STANDARD. */
export function vtimezone(tz: string, year: number): string[] {
  const off = (m: number) => {
    const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date(Date.UTC(year, m, 15))).find((x) => x.type === 'timeZoneName')?.value ?? 'GMT';
    const v = name.replace('GMT', '') || '+00:00';
    return v.replace(':', '');
  };
  const winter = off(0);
  const summer = off(6);
  if (winter === summer) return ['BEGIN:VTIMEZONE', `TZID:${tz}`, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', `TZOFFSETFROM:${winter}`, `TZOFFSETTO:${winter}`, 'END:STANDARD', 'END:VTIMEZONE'];
  return [
    'BEGIN:VTIMEZONE', `TZID:${tz}`,
    'BEGIN:DAYLIGHT', 'DTSTART:19700329T020000', `TZOFFSETFROM:${winter}`, `TZOFFSETTO:${summer}`, 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'DTSTART:19701025T030000', `TZOFFSETFROM:${summer}`, `TZOFFSETTO:${winter}`, 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
    'END:VTIMEZONE',
  ];
}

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
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kompass//Familien-Dashboard//DE', 'CALSCALE:GREGORIAN',
    ...(zoned ? vtimezone(tz, new Date(ev.start).getFullYear()) : []),
    'BEGIN:VEVENT', `UID:${uid.replace(/[\r\n]/g, '')}`, `DTSTAMP:${utc(now.toISOString())}`, when('DTSTART', ev.start), when('DTEND', ev.end),
    `SUMMARY:${icsText(ev.title)}`,
    ...(ev.location ? [`LOCATION:${icsText(ev.location)}`] : []),
    ...(ev.notes ? [`DESCRIPTION:${icsText(ev.notes)}`] : []),
    ...(rrule ? [`RRULE:${rrule}`] : []),
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Ein Vorkommen einer Serie ausschliessen: EXDATE passend zur DTSTART-Form der Serie einfuegen. */
export function addExdate(ics: string, occurrenceStart: string, allDay: boolean): string {
  const unfolded = ics.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);
  const begin = lines.findIndex((l, i) => l === 'BEGIN:VEVENT' && !lines.slice(i, lines.indexOf('END:VEVENT', i)).some((x) => x.startsWith('RECURRENCE-ID')));
  if (begin < 0) throw new Error('Serie nicht gefunden');
  const endIdx = lines.indexOf('END:VEVENT', begin);
  const dtstart = lines.slice(begin, endIdx).find((l) => l.startsWith('DTSTART')) ?? '';
  const tzid = /TZID=([^:;]+)/.exec(dtstart)?.[1];
  const ex = allDay || dtstart.includes('VALUE=DATE')
    ? `EXDATE;VALUE=DATE:${date(occurrenceStart.slice(0, 10))}`
    : tzid ? `EXDATE;TZID=${tzid}:${wallTime(occurrenceStart, tzid)}` : `EXDATE:${utc(occurrenceStart)}`;
  lines.splice(endIdx, 0, ex);
  return lines.map(fold).join('\r\n');
}
