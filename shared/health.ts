// Ausfälle sichtbar machen (rein): Erinnerungen kommen nicht an, die Prüfung scheitert, Schulferien fehlen –
// als Hinweise oben in den Einstellungen (Punkt am Zahnrad), nur für Eltern.
import { plain, shortWhen, type Problem } from './problems.ts';
import type { ReminderHealth } from './sleep.ts';
import type { ErrorKind } from './types.ts';

/** Erst nach so langer Störung melden (eine einzelne gescheiterte Minute holt die nächste nach) */
export const CHECK_GRACE_MS = 5 * 60_000;
/** Gestörtes Netz/Push-Dienst erst melden, wenn es nicht von selbst vorbeigeht: so viele Fehlversuche über so lange
 *  (eine nächtliche DSL-Trennung soll morgens keinen Fehlalarm geben). Lehnt der Dienst ab (403 …), gleich melden. */
export const PUSH_GRACE_MS = 60 * 60_000;
export const PUSH_GRACE_COUNT = 3;

/** Zustellung gilt als gestört: Dienst lehnt ab, oder Netz/Dienst scheitert auch noch eine Stunde nach dem ersten
 *  Fehlversuch. Nicht „seit einer Stunde her“: ein einzelner Aussetzer nachts (3 Versuche einer Erinnerung) bliebe sonst
 *  bis zur nächsten geklappten Zustellung als Fehler stehen. Gilt für den Hinweis und die Geräteliste. */
export const pushFailing = (f: { kind: string; since: string; lastAt: string; count: number }) =>
  f.kind === 'rejected' || (f.count >= PUSH_GRACE_COUNT && Date.parse(f.lastAt) - Date.parse(f.since) >= PUSH_GRACE_MS);
/** Ferien so lange nicht aktualisiert (bei Fehler) ⇒ Hinweis; gültig bleiben sie trotzdem */
export const HOLIDAY_STALE_MS = 7 * 86_400_000;

/** Stand der Feiertage und Schulferien (server/holidays.ts) */
export interface HolidayHealth {
  /** Schulferien sind eingeschaltet, aber für mindestens ein gewähltes Land liegen keine Daten vor */
  schoolMissing: boolean;
  /** Letzter Abruf scheiterte (null = klappte oder noch nicht versucht) */
  error: string | null;
  /** Grund der Störung (server/errorKind.ts) */
  errorKind?: ErrorKind | null;
  fetchedAt: string | null;
}

const when = shortWhen;

/** Erinnerungen: Prüfung scheitert länger als 5 Min., oder Geräte bekommen nichts zugestellt */
export function deliveryProblems(h: ReminderHealth | undefined, now = Date.now(), timeZone = 'Europe/Berlin'): Problem[] {
  if (!h) return [];
  const out: Problem[] = [];
  if (h.checkError && now - Date.parse(h.checkError.since) >= CHECK_GRACE_MS) {
    out.push({
      id: 'check',
      action: 'info',
      title: 'Erinnerungen werden gerade nicht geprüft',
      detail: `Seit ${when(h.checkError.since, timeZone)} fallen fällige Erinnerungen aus. Ursache: ${plain(h.checkError.message, h.checkError.kind)}`,
    });
  }
  for (const f of h.failing ?? []) {
    if (!pushFailing(f)) continue;
    // Statuscodes nicht zeigen (Ursache steht im Protokoll); Abhilfe geht nur am Gerät selbst
    const why = f.kind === 'rejected' ? 'Der Push-Dienst nimmt für dieses Gerät nichts mehr an' : 'Der Push-Dienst ist nicht erreichbar';
    out.push({
      id: `push:${f.owner}:${f.device}:${f.since}`,
      action: 'account',
      title: `Erinnerungen kommen auf „${f.device}“ (${f.owner}) nicht an`,
      detail: `Seit ${when(f.since, timeZone)}. ${why}. Abhilfe am „${f.device}“ selbst: Einstellungen → Konto → Erinnerungen aus- und wieder einschalten.`,
    });
  }
  for (const e of h.ended ?? []) {
    out.push({
      id: `push-ended:${e.owner}:${e.device}:${e.at}`,
      action: 'account',
      title: `Erinnerungen auf „${e.device}“ (${e.owner}) beendet`,
      detail: `Seit ${when(e.at, timeZone)}: Die Anmeldung auf diesem Gerät ist abgelaufen. Abhilfe am „${e.device}“: neu anmelden, dann Einstellungen → Konto → Erinnerungen einschalten.`,
    });
  }
  return out;
}

/** Schulferien fehlen (dann erscheinen Aufgaben „an Schultagen“ auch in den Ferien) oder sind lange nicht aktualisiert */
export function holidayProblem(h: HolidayHealth | undefined, now = Date.now()): Problem | null {
  if (!h) return null;
  if (h.schoolMissing) {
    return {
      id: 'holidays',
      action: 'look',
      title: 'Schulferien fehlen',
      detail: `Kompass konnte die Ferien nicht laden${h.error ? ` (${plain(h.error, h.errorKind)})` : ''}. Bis dahin erscheinen Aufgaben „an Schultagen“ auch in den Ferien.`,
    };
  }
  if (h.error && h.fetchedAt && now - Date.parse(h.fetchedAt) >= HOLIDAY_STALE_MS) {
    return {
      id: 'holidays',
      action: 'look',
      title: 'Ferien und Feiertage seit Tagen nicht aktualisiert',
      detail: `Kompass nutzt den letzten Stand. Ursache: ${plain(h.error, h.errorKind)}`,
    };
  }
  return null;
}
