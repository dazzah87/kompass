// Nächtliches Update (scripts/auto-update.sh, Zeitplan kompass-update.timer): Ergebnis der letzten Runde → Hinweis am Zahnrad (nur Admin).
import { shortWhen, type Problem } from './problems.ts';

/** Was scripts/auto-update.sh nach jeder Runde in .update/auto.json schreibt (code wie scripts/update.sh) */
export interface AutoUpdateResult {
  at: string;
  code: number;
  message: string;
}
/** Läuft täglich: so lange ohne Runde, obwohl eingeschaltet ⇒ Zeitplan fehlt oder hängt */
export const AUTO_UPDATE_STALE_MS = 3 * 86_400_000;

const STALE_DETAIL = 'Auf dem Server prüfen: systemctl status kompass-update.timer – eingerichtet wird er mit npm run service:install.';

/** Hinweis zum nächtlichen Update, sonst null. Ein Fehlschlag gilt, bis Kompass danach neu gestartet ist
 *  (z. B. durch ein gelungenes Update von Hand) – `startedAt` = Start des laufenden Servers. */
export function autoUpdateProblem(
  enabled: boolean,
  r: AutoUpdateResult | null,
  startedAt: number,
  now: number,
  tz: string,
): Problem | null {
  if (!enabled) return null;
  const at = r ? Date.parse(r.at) : NaN;
  if (!r || Number.isNaN(at))
    return now - startedAt >= AUTO_UPDATE_STALE_MS
      ? { id: 'auto-update', action: 'info', title: 'Automatisches Update lief noch nie', detail: STALE_DETAIL }
      : null;
  if (now - at >= AUTO_UPDATE_STALE_MS)
    return {
      id: 'auto-update',
      action: 'info',
      title: 'Automatisches Update läuft nicht mehr',
      detail: `Zuletzt am ${shortWhen(r.at, tz)}. ${STALE_DETAIL}`,
    };
  // Code 3 (kann nicht speichern) meldet schon der Hinweis zum Speichern
  if (r.code === 0 || r.code === 3 || at < startedAt) return null;
  const when = shortWhen(r.at, tz);
  if (r.code === 2)
    return {
      id: 'auto-update',
      action: 'info',
      title: 'Update zurückgenommen',
      detail: `Die neue Version lief am ${when} nicht – Kompass läuft weiter mit dem alten Stand. Nächste Nacht wird es erneut versucht.`,
    };
  return {
    id: 'auto-update',
    action: 'info',
    title: 'Automatisches Update fehlgeschlagen',
    detail: `${when}: ${r.message || 'Grund unbekannt'}. Protokoll: .update/auto-update.log im Kompass-Ordner.`,
  };
}
