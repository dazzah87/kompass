// Hinweise am Zahnrad – fertig auf dem Server zusammengestellt: Kalender-Links und Konten (mit gespeichertem Grund),
// Sicherung und nächtliches Update (nur Admin), Erinnerungen, Ruhezustand, Feiertage, Cookidoo. Die App holt eine Liste statt fünf Abfragen.
import { isAbsent } from './sourceStatus.ts';
import { backupProblems, cookidooProblem, findProblems, saveProblem, type BackupStatus, type Problem } from '../shared/problems.ts';
import { deliveryProblems, holidayProblem } from '../shared/health.ts';
import { sleepProblems, type ReminderHealth } from '../shared/sleep.ts';
import { listOn } from '../shared/features.ts';
import { TZ } from './config.ts';
import { autoUpdateProblem } from '../shared/autoUpdate.ts';
import { autoUpdateOn, readAutoUpdate, SERVER_STARTED } from './autoUpdate.ts';
import { cookidooHealth } from './addons/cookidoo/service.ts';
import { holidayHealth } from './holidays.ts';
import { macSleepMinutes } from './macSleep.ts';
import { offsiteStatus } from './offsite.ts';
import { endedDevices, pruneDevices, pushFailure } from './push/send.ts';
import { getCheckError, getLastPause } from './push/service.ts';
import { getDb, localBackupStatus, restoredStatus, saveStatus } from './store.ts';

/** Stand der Sicherungen (auch für Daten & Sicherung, `GET /admin/backup`) */
export const backupStatus = (): BackupStatus => ({
  ...offsiteStatus(),
  saveError: saveStatus(),
  localError: localBackupStatus(),
  restoredFrom: restoredStatus(),
});

/** Kommen Erinnerungen an? Ruhezustand des Macs, zuletzt verpasste, Zahl der Geräte (alle Logins), Geräte ohne Zustellung
 *  (`failing`) und scheiternde Prüfung (`checkError`) – Hinweise daraus in shared/health.ts */
export async function reminderHealth(): Promise<ReminderHealth> {
  const subs = pruneDevices();
  const owner = (id: string) => getDb().users.find((u) => u.id === id)?.displayName ?? '?';
  const failing = subs.flatMap((s) => {
    const f = pushFailure(s.id);
    return f ? [{ device: s.device, owner: owner(s.userId), ...f }] : [];
  });
  const ended = endedDevices().map((e) => ({ device: e.device, owner: owner(e.userId), at: e.at }));
  return {
    sleepMinutes: await macSleepMinutes(),
    pause: getLastPause(),
    devices: subs.length,
    failing,
    ended,
    checkError: getCheckError(),
  };
}

/** Alle Hinweise für Eltern; Sicherung nur für Admins (nur sie kommen an den Server) – „kann nicht speichern“ für alle Eltern. Reihenfolge: Speichern/Sicherung,
 *  Erinnerungen, Ruhezustand, Ferien, Kalender, Cookidoo. Schonfristen gelten ab `now` – die App fragt jede Minute neu. */
export async function problemsFor(admin: boolean, now = Date.now()): Promise<Problem[]> {
  const db = getDb();
  const push = await reminderHealth();
  const status = backupStatus();
  const b = admin ? backupProblems(status, now) : status.saveError ? [saveProblem(null)] : [];
  const up = admin ? autoUpdateProblem(autoUpdateOn(), readAutoUpdate(), SERVER_STARTED, now, TZ) : null;
  const h = holidayProblem(holidayHealth(), now);
  const ck = db.cookidoo.link && listOn(db.settings, 'shopping') ? cookidooProblem(cookidooHealth(), now) : null;
  return [
    ...b,
    ...(up ? [up] : []),
    ...deliveryProblems(push, now, TZ),
    ...sleepProblems(push, now, TZ),
    ...(h ? [h] : []),
    ...findProblems(db.calendars, db.accounts, now, isAbsent),
    ...(ck ? [ck] : []),
  ];
}
