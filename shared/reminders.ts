// Erinnerungen: welche Termine wann an wen gehen, Text der Nachricht, erlaubte Push-Dienste (rein, ohne Netz).
import type { CalendarEvent, ReminderPrefs } from './types.ts';

export const REMINDER_LEADS = [0, 5, 15, 30, 60, 120] as const;
export const DEFAULT_REMINDERS: ReminderPrefs = { lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00' };
/** Nach einer Pause (Mac im Ruhezustand) hoechstens so weit zurueck nachholen – aeltere Erinnerungen sind wertlos */
export const MAX_CATCH_UP_MS = 15 * 60_000;

/** Welche Termine fuer eine Pruefung geladen werden: ab dem nachholbaren Bereich bis zum laengsten Vorlauf (+ Puffer) */
export function eventWindow(last: number, now: number): { from: Date; to: Date } {
  return { from: new Date(Math.max(last, now - MAX_CATCH_UP_MS) - 60_000), to: new Date(now + (Math.max(...REMINDER_LEADS) + 60) * 60_000) };
}

export function normalizeReminders(v: unknown): ReminderPrefs {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<ReminderPrefs>;
  return {
    lead: REMINDER_LEADS.includes(o.lead as never) ? (o.lead as number) : DEFAULT_REMINDERS.lead,
    scope: o.scope === 'all' ? 'all' : 'mine',
    weekly: typeof o.weekly === 'boolean' ? o.weekly : DEFAULT_REMINDERS.weekly,
    weeklyAt: typeof o.weeklyAt === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(o.weeklyAt) ? o.weeklyAt : DEFAULT_REMINDERS.weeklyAt,
  };
}

export const leadLabel = (lead: number) => (lead === 0 ? 'Zum Beginn' : lead < 60 ? `${lead} Min. vorher` : `${lead / 60} Std. vorher`);

export interface ReminderUser { id: string; memberId: string | null; reminders: ReminderPrefs }
export interface DueReminder { userId: string; event: CalendarEvent }

/** Betrifft der Termin diese Person? Familien-Termine (ohne Personen) immer; ohne verknuepfte Person alles.
 *  Termine/Aufgaben der Kinder (`kids`, ohne eigenes Eltern-Login) gelten fuer Eltern auch bei „Meine“ –
 *  Kinder haben kein Handy-Login, sonst bekaeme sie niemand. */
export const concerns = (e: Pick<CalendarEvent, 'memberIds'>, u: ReminderUser, kids: ReadonlySet<string> = NO_KIDS) =>
  u.reminders.scope === 'all' || !u.memberId || e.memberIds.length === 0 || e.memberIds.includes(u.memberId) || e.memberIds.some((m) => kids.has(m));
const NO_KIDS: ReadonlySet<string> = new Set();

/** Erinnerungen, deren Zeitpunkt (Beginn − Vorlauf) in (from, to] liegt – höchstens `catchUp` zurück.
 *  Ganztags, Feiertage und Geburtstage nicht. */
export function dueReminders(events: CalendarEvent[], users: ReminderUser[], from: number, to: number, kids?: ReadonlySet<string>, catchUp = MAX_CATCH_UP_MS): DueReminder[] {
  const start = Math.max(from, to - catchUp);
  const out: DueReminder[] = [];
  const seen = new Set<string>();
  for (const e of events) {
    if (e.allDay || e.origin === 'holiday' || e.origin === 'birthday') continue;
    const begin = Date.parse(e.start);
    if (Number.isNaN(begin)) continue;
    for (const u of users) {
      const at = begin - u.reminders.lead * 60_000;
      // derselbe Termin kann doppelt vorkommen (z. B. in zwei Kalendern) – je Person nur einmal
      const key = `${u.id}|${e.title}|${e.start}`;
      if (at > start && at <= to && concerns(e, u, kids) && !seen.has(key)) {
        seen.add(key);
        out.push({ userId: u.id, event: e });
      }
    }
  }
  return out;
}

export interface PushMessage { title: string; body: string; url: string; tag: string }

/** Text fuer den Sperrbildschirm, z. B. „Zahnarzt“ / „in 15 Min. · 14:30 · Praxis“ */
export function reminderMessage(e: CalendarEvent, now: number, timeZone: string): PushMessage {
  const begin = Date.parse(e.start);
  const time = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone }).format(begin);
  const mins = Math.round((begin - now) / 60_000);
  const h = Math.floor(mins / 60);
  const when = mins <= 0 ? 'jetzt' : mins < 60 ? `in ${mins} Min.` : `in ${h} Std.${mins % 60 ? ` ${mins % 60} Min.` : ''}`;
  return { title: e.title || 'Termin', body: [when, `${time} Uhr`, e.location].filter(Boolean).join(' · '), url: '/', tag: e.id };
}

/** Nur bekannte Push-Dienste der Browser-Hersteller – sonst koennte ein Abo den Server beliebige Adressen aufrufen lassen */
const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/];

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
