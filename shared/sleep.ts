// Ruhezustand des Kompass-Rechners (rein): Schläft der Mac, gehen keine Erinnerungen raus. Kompass merkt die Lücke,
// zählt die verpassten Erinnerungen und meldet beides oben in den Einstellungen (Punkt am Zahnrad).
import { MAX_CATCH_UP_MS } from './reminders.ts';
import { shortWhen, type Problem } from './problems.ts';
import type { ErrorKind } from './types.ts';

/** Zuletzt bemerkte Pause: von–bis (ISO) und wie viele Erinnerungen dabei ausfielen */
export interface Pause {
  from: string;
  to: string;
  missed: number;
}
export interface ReminderHealth {
  sleepMinutes: number | null;
  pause: Pause | null;
  devices: number;
  /** Geräte, an die zuletzt nichts zugestellt werden konnte (shared/health.ts) */
  failing?: PushFailure[];
  /** Geräte, deren Erinnerungen endeten, weil die Anmeldung ablief (at = seit wann) */
  ended?: { device: string; owner: string; at: string }[];
  /** Die minütliche Prüfung scheitert seit `since` */
  /** kind: Grund der Störung (server/errorKind.ts) */
  checkError?: { since: string; message: string; kind?: ErrorKind } | null;
}
/** Gerät bekommt nichts zugestellt. kind: rejected = Push-Dienst lehnt ab (z. B. 403, bleibt meist so),
 *  unreachable = Netz/Dienst gestört (5xx, 429, kein Netz – geht meist von selbst vorbei); count = Fehlversuche seit `since`,
 *  lastAt = letzter Fehlversuch */
export interface PushFailure {
  device: string;
  owner: string;
  since: string;
  lastAt: string;
  reason: string;
  kind: PushFailureKind;
  count: number;
}
export type PushFailureKind = 'rejected' | 'unreachable';

/** Höchstens so weit zurück verpasste Erinnerungen zählen (nach Tagen aus ist die Zahl ohnehin nur ein Hinweis) */
export const COUNT_BACK_MS = 3 * 86_400_000;
/** So lange bleibt der Hinweis „verpasst“ stehen */
export const PAUSE_NOTICE_MS = 3 * 86_400_000;

/** Ausgabe von `pmset -g` (macOS): Minuten bis zum Ruhezustand, 0 = nie; unbekannt ⇒ null */
export function parsePmsetSleep(out: string): number | null {
  const m = /^\s*sleep\s+(\d+)/m.exec(out);
  return m ? Number(m[1]) : null;
}

/** Zeitraum, dessen Erinnerungen nicht mehr nachgeholt werden (älter als 15 Min.), oder null ohne nennenswerte Pause */
export function missedWindow(last: number, now: number): { from: number; to: number } | null {
  const to = now - MAX_CATCH_UP_MS;
  if (to <= last + 60_000) return null;
  return { from: Math.max(last, now - COUNT_BACK_MS), to };
}

const when = shortWhen;

/** Hinweise für die Einstellungen: verpasste Erinnerungen (die letzten 3 Tage) und ein Mac, der von selbst einschläft */
export function sleepProblems(h: ReminderHealth | undefined, now = Date.now(), timeZone = 'Europe/Berlin'): Problem[] {
  if (!h || !h.devices) return [];
  const out: Problem[] = [];
  if (h.pause && h.pause.missed > 0 && now - Date.parse(h.pause.to) < PAUSE_NOTICE_MS) {
    out.push({
      id: 'pause',
      action: 'sleep',
      title: `${h.pause.missed} ${h.pause.missed === 1 ? 'Erinnerung' : 'Erinnerungen'} verpasst`,
      detail: `Der Kompass-Rechner war von ${when(h.pause.from, timeZone)} bis ${when(h.pause.to, timeZone)} nicht wach.`,
    });
  }
  if (h.sleepMinutes) {
    out.push({
      id: 'sleep',
      action: 'sleep',
      title: `Kompass-Rechner schläft nach ${h.sleepMinutes} Min. ein`,
      detail:
        'Dann kommen keine Erinnerungen. Am Mac: Systemeinstellungen → Energie → „Automatischen Ruhezustand bei ausgeschaltetem Display verhindern“ einschalten (oder im Terminal: sudo pmset -c sleep 0).',
    });
  }
  return out;
}
