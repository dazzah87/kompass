// Erinnerungen: welche Termine wann an wen gehen, Text der Nachricht, erlaubte Push-Dienste (rein, ohne Netz).
import { isTime } from './dates.ts';
import { beginOf, leadsFor, MAX_EVENT_LEAD } from './eventReminders.ts';
import { localDay } from './zone.ts';
import type { CalendarEvent, ReminderPrefs } from './types.ts';

export const REMINDER_LEADS = [0, 5, 15, 30, 60, 120] as const;
export const DEFAULT_REMINDERS: ReminderPrefs = { lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00', trips: true };
/** Nach einer Pause (Mac im Ruhezustand) hoechstens so weit zurueck nachholen – aeltere Erinnerungen sind wertlos */
export const MAX_CATCH_UP_MS = 15 * 60_000;

/** So weit voraus reicht die längste Erinnerung (auch je Termin, shared/eventReminders.ts) – plus Puffer */
export const LOOK_AHEAD_MS = (Math.max(...REMINDER_LEADS, MAX_EVENT_LEAD) + 60) * 60_000;

/** Welche Termine fuer eine Pruefung geladen werden: ab dem nachholbaren Bereich bis zum laengsten Vorlauf (+ Puffer) */
export function eventWindow(last: number, now: number): { from: Date; to: Date } {
  return { from: new Date(Math.max(last, now - MAX_CATCH_UP_MS) - 60_000), to: new Date(now + LOOK_AHEAD_MS) };
}

export function normalizeReminders(v: unknown): ReminderPrefs {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<ReminderPrefs>;
  return {
    lead: REMINDER_LEADS.includes(o.lead as never) ? (o.lead as number) : DEFAULT_REMINDERS.lead,
    scope: o.scope === 'all' ? 'all' : 'mine',
    weekly: typeof o.weekly === 'boolean' ? o.weekly : DEFAULT_REMINDERS.weekly,
    weeklyAt: isTime(o.weeklyAt) ? o.weeklyAt : DEFAULT_REMINDERS.weeklyAt,
    trips: typeof o.trips === 'boolean' ? o.trips : DEFAULT_REMINDERS.trips,
  };
}

export const leadLabel = (lead: number) => (lead === 0 ? 'Zu Beginn' : lead < 60 ? `${lead} Min. vorher` : `${lead / 60} Std. vorher`);

export interface ReminderUser {
  id: string;
  memberId: string | null;
  reminders: ReminderPrefs;
}
export interface DueReminder {
  userId: string;
  event: CalendarEvent;
}

/** Betrifft der Termin diese Person? Familien-Termine (ohne Personen) immer; ohne verknuepfte Person alles.
 *  Termine/Aufgaben der Kinder (`kids`, ohne eigenes Eltern-Login) gelten fuer Eltern auch bei „Meine“ –
 *  Kinder haben kein Handy-Login, sonst bekaeme sie niemand. */
export const concerns = (e: Pick<CalendarEvent, 'memberIds'>, u: ReminderUser, kids: ReadonlySet<string> = NO_KIDS) =>
  u.reminders.scope === 'all' ||
  !u.memberId ||
  e.memberIds.length === 0 ||
  e.memberIds.includes(u.memberId) ||
  e.memberIds.some((m) => kids.has(m));
const NO_KIDS: ReadonlySet<string> = new Set();

/** Erinnerungen, deren Zeitpunkt (Beginn − Vorlauf) in (from, to] liegt – höchstens `catchUp` zurück.
 *  Vorlauf: am eigenen Termin gewählt, sonst der des Logins; ganztags nur mit eigener Wahl (Beginn = Mitternacht in
 *  `timeZone`). Feiertage und Geburtstage nie. */
export function dueReminders(
  events: CalendarEvent[],
  users: ReminderUser[],
  from: number,
  to: number,
  kids?: ReadonlySet<string>,
  catchUp = MAX_CATCH_UP_MS,
  timeZone = 'UTC',
): DueReminder[] {
  const start = Math.max(from, to - catchUp);
  const out: DueReminder[] = [];
  const seen = new Set<string>();
  for (const e of events) {
    if (e.origin === 'holiday' || e.origin === 'birthday') continue;
    const begin = beginOf(e, timeZone);
    if (Number.isNaN(begin)) continue;
    for (const u of users) {
      if (!concerns(e, u, kids)) continue;
      for (const lead of leadsFor(e, u.reminders.lead)) {
        const at = begin - lead * 60_000;
        // derselbe Termin kann doppelt vorkommen (z. B. in zwei Kalendern) – je Person und Zeitpunkt nur einmal
        const key = `${u.id}|${e.title}|${e.start}|${at}`;
        if (at > start && at <= to && !seen.has(key)) {
          seen.add(key);
          out.push({ userId: u.id, event: e });
        }
      }
    }
  }
  return out;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

const DAY_WORDS = ['heute', 'morgen', 'übermorgen'];
/** „heute“, „morgen“, „übermorgen“, sonst Wochentag – in der Ortszeit */
function dayWord(day: string, now: number, timeZone: string): string {
  const n = Math.round((Date.parse(day) - Date.parse(localDay(now, timeZone))) / 86_400_000);
  return DAY_WORDS[n] ?? new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone: 'UTC' }).format(Date.parse(day));
}

/** Text fuer den Sperrbildschirm, z. B. „Zahnarzt“ / „in 15 Min. · 14:30 · Praxis“; weiter voraus „morgen · 14:30 Uhr“,
 *  ganztags „morgen · ganztägig“ */
/** „für Nutzer 3“ / „für Nutzer 3 und Nutzer 4“ – nur Kinder: Eltern bekommen deren Erinnerungen und sollen sehen, für wen.
 *  Die eigenen Termine der Eltern bleiben ohne Namen. */
export function forKids(
  ids: readonly (string | null)[],
  kids: ReadonlySet<string>,
  members: readonly { id: string; name: string }[],
): string | undefined {
  const names = members.filter((m) => kids.has(m.id) && ids.includes(m.id)).map((m) => m.name);
  if (!names.length) return undefined;
  return `für ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`}`;
}

/** who: „für Nutzer 3“ (forKids) oder nichts */
export function reminderMessage(e: CalendarEvent, now: number, timeZone: string, who?: string): PushMessage {
  const msg = (body: (string | undefined)[]) => ({
    title: e.title || 'Termin',
    body: body.filter(Boolean).join(' · '),
    url: '/',
    tag: e.id,
  });
  if (e.allDay) return msg([dayWord(e.start.slice(0, 10), now, timeZone), 'ganztägig', who, e.location]);
  const begin = Date.parse(e.start);
  const time = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone }).format(begin);
  const mins = Math.round((begin - now) / 60_000);
  const h = Math.floor(mins / 60);
  const when =
    mins <= 0
      ? 'jetzt'
      : mins < 60
        ? `in ${mins} Min.`
        : mins <= 180
          ? `in ${h} Std.${mins % 60 ? ` ${mins % 60} Min.` : ''}`
          : dayWord(localDay(begin, timeZone), now, timeZone);
  return msg([when, `${time} Uhr`, who, e.location]);
}

/** Nur bekannte Push-Dienste der Browser-Hersteller – sonst koennte ein Abo den Server beliebige Adressen aufrufen lassen */
const PUSH_HOSTS = [
  /^web\.push\.apple\.com$/,
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
];

export function isPushEndpoint(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 1000) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && PUSH_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

/** Grobe Geraete-Bezeichnung aus dem User-Agent (nur zur Anzeige in der Liste) */
export function deviceName(ua: string): string {
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && /Mobile/.test(ua))) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  return 'Gerät';
}

/** Angemeldete Geräte: gespeicherter Browser-Text ⇒ „iPhone“, „iPad“ … statt „Mozilla/5.0 (…“; Unbekanntes ⇒ „Browser“ */
export const sessionName = (ua: string) => {
  const d = deviceName(ua);
  return d === 'Gerät' ? 'Browser' : d;
};

/** Name einer Browser-Sitzung in „Angemeldete Geräte“: das Gerät, das die App meldet; sonst aus dem Namen
 *  (alte Sitzungen speicherten den Browser-Text gekürzt auf 60 Zeichen – iPads hießen dort noch „Macintosh“) */
export const sessionLabel = (s: { name: string; device?: string | null }) =>
  s.device && s.device !== 'Gerät' ? s.device : s.name.startsWith('Mozilla/') ? sessionName(s.name) : s.name;
