// Zustand der Hintergrundaufgaben (Einstellungen → Verwaltung → Zustand): wann jede zuletzt geklappt hat.
// Rein: der Server liefert die Zeitpunkte (server/jobs.ts), hier steht, ab wann das als „hängt“ gilt.

export type JobKey = 'calendars' | 'reminders' | 'holidays' | 'cookidoo' | 'plex';
/** lastOkAt: zuletzt ganz geklappt (Kalender: der am längsten nicht mehr geladene), null = seit dem Start noch nie */
export interface JobStatus {
  key: JobKey;
  lastOkAt: string | null;
}

export const JOB_TITLES: Record<JobKey, string> = {
  calendars: 'Kalender abgleichen',
  reminders: 'Erinnerungen prüfen',
  holidays: 'Feiertage & Ferien',
  cookidoo: 'Cookidoo abgleichen',
  plex: 'Musik von Plex bereithalten',
};

const MIN = 60_000;
/** Ab wann eine Aufgabe als hängend gilt – großzügig über ihrem Takt (Abgleich jede Minute, Ferien täglich) */
export const JOB_STALE_MS: Record<JobKey, number> = {
  calendars: 2 * 60 * MIN, // wie der Hinweis am Zahnrad für Konten (shared/problems.ts)
  reminders: 5 * MIN,
  holidays: 3 * 24 * 60 * MIN,
  cookidoo: 30 * MIN,
  plex: 30 * MIN, // alle 9,5 Minuten
};

/** ok = läuft, old = zu lange nicht geklappt, unknown = seit dem Start noch nie (z. B. gerade neu gestartet) */
export function jobState(j: JobStatus, now: number): 'ok' | 'old' | 'unknown' {
  if (!j.lastOkAt) return 'unknown';
  return now - Date.parse(j.lastOkAt) > JOB_STALE_MS[j.key] ? 'old' : 'ok';
}

/** Ältester Zeitpunkt; ein „noch nie“ (null) gewinnt – dann ist mindestens eine Quelle noch nicht geladen */
export function oldest(times: readonly (string | null)[]): string | null {
  if (times.some((t) => t === null)) return null;
  return times.length ? [...(times as string[])].sort()[0]! : null;
}
