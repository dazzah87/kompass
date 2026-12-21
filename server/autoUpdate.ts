// Nächtliches Update: liest das Ergebnis der letzten Runde, das scripts/auto-update.sh in den Kompass-Ordner schreibt.
// Der Dienst darf den Ordner nur lesen – geschrieben wird die Datei vom Update selbst (root).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AutoUpdateResult } from '../shared/autoUpdate.ts';
import { cleanText } from '../shared/text.ts';

/** Start dieses Server-Prozesses (ms) – ein Fehlschlag davor ist durch einen neueren Stand erledigt */
export const SERVER_STARTED = Date.now();

/** Eingeschaltet über AUTO_UPDATE=1 in .env (scripts/install-linux-autoupdate.sh richtet danach den Zeitplan ein) */
export const autoUpdateOn = (env: NodeJS.ProcessEnv = process.env) => env.AUTO_UPDATE?.trim() === '1';

/** Letzte Runde aus .update/auto.json; fehlt oder kaputt ⇒ null */
export function readAutoUpdate(dir = process.cwd()): AutoUpdateResult | null {
  try {
    const raw: unknown = JSON.parse(readFileSync(join(dir, '.update', 'auto.json'), 'utf8'));
    if (!raw || typeof raw !== 'object') return null;
    const { at, code, message } = raw as Record<string, unknown>;
    if (typeof at !== 'string' || !Number.isInteger(code)) return null;
    return { at: cleanText(at, 40), code: code as number, message: cleanText(message, 200) };
  } catch {
    return null;
  }
}
