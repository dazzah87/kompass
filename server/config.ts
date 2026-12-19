// Zeitzone des Haushalts – EINE für den ganzen Server-Prozess.
// Ohne das rechneten date-fns und `new Date().getDate()` in der Zeitzone des Macs, `shared/zone.ts` aber in TZ:
// auf einem Mac mit anderer Systemzeit lagen „heute“, Geburtstage oder Ganztags-Termine dann um einen Tag daneben.
import { localDay } from '../shared/zone.ts';

export const DEFAULT_TZ = 'Europe/Berlin';

/** Gültige IANA-Zone (z. B. Europe/Berlin)? Unbekannte Namen würden Intl sonst bei jedem Aufruf scheitern lassen. */
export function validZone(tz: string | undefined): tz is string {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Liest TZ aus der Umgebung (.env), fällt auf Europe/Berlin zurück und stellt den Prozess auf diese Zone ein. */
export function resolveZone(env: NodeJS.ProcessEnv = process.env): string {
  const tz = validZone(env.TZ) ? env.TZ : DEFAULT_TZ;
  if (env.TZ && tz !== env.TZ) console.warn(`TZ="${env.TZ}" ist keine bekannte Zeitzone – Kompass rechnet mit ${DEFAULT_TZ}.`);
  // Zuweisen (nicht nur lesen): Node stellt die Ortszeit des Prozesses dann sofort um
  env.TZ = tz;
  return tz;
}

export const TZ = resolveZone();

/** Heutiges Ortsdatum im Haushalt (YYYY-MM-DD) */
export const today = (now: Date | number = Date.now()) => localDay(+now, TZ);
