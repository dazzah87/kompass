// Wann jede Hintergrundaufgabe zuletzt geklappt hat (Einstellungen → Verwaltung → Zustand). Nur Zeitpunkte, keine Fehlertexte –
// was genau klemmt, steht im Hinweis am Zahnrad (server/problems.ts).
import { oldest, type JobStatus } from '../shared/jobs.ts';
import { cookidooStatus } from './addons/cookidoo/service.ts';
import { lastCheckOk } from './push/service.ts';
import { lastOk } from './schedule.ts';
import { getDb } from './store.ts';

export function jobList(): JobStatus[] {
  const db = getDb();
  const out: JobStatus[] = [{ key: 'reminders', lastOkAt: lastCheckOk() }];
  // Kalender: Links und verbundene Konten, ohne Demo und Abgeschaltetes – der am längsten nicht geladene zählt
  const sources = [...db.calendars.filter((c) => c.enabled && c.provider !== 'demo'), ...db.accounts];
  if (sources.length) out.unshift({ key: 'calendars', lastOkAt: oldest(sources.map((s) => s.lastSync)) });
  if (db.holidayCache) out.push({ key: 'holidays', lastOkAt: db.holidayCache.fetchedAt });
  const cookidoo = cookidooStatus();
  if (cookidoo.connected) out.push({ key: 'cookidoo', lastOkAt: cookidoo.lastSync });
  if (db.plex && db.settings.features.home) out.push({ key: 'plex', lastOkAt: lastOk('plex') });
  return out;
}
