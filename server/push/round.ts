// Buchführung der minütlichen Erinnerungsprüfung (server/push/service.ts): Fehler merken, Zeitlimit, keine zwei Runden
// gleichzeitig, letzte geklappte Runde für /api/health.
import { errorKind } from '../errorKind.ts';
import type { ErrorKind } from '../../shared/types.ts';

/** Scheitert die Prüfung (seit wann, zuletzt woran) – nur im Speicher; für den Hinweis am Zahnrad */
let checkError: { since: string; message: string; kind: ErrorKind } | null = null;
export const getCheckError = () => checkError;
/** Zuletzt ganz durchgelaufene Prüfung (ISO, nur im Speicher) – für /api/health: steht sie still, fällt das auch von außen auf */
let lastOk: string | null = null;
export const lastCheckOk = () => lastOk;
/** Höchstdauer einer Runde: Hängt eine Abfrage (Kalender-Server antwortet nie), meldet das der Hinweis am Zahnrad */
export const CHECK_LIMIT_MS = 50_000;
let running: Promise<unknown> | null = null;

/** Eine Runde mit Buchführung: Fehler merken (sonst merkt niemand, dass jede Minute scheitert), Erfolg löscht ihn.
 *  Läuft die vorige Runde noch, startet keine zweite daneben (sonst kämen Erinnerungen doppelt). */
export async function runCheck(check: () => Promise<unknown>, limitMs = CHECK_LIMIT_MS): Promise<void> {
  if (running) {
    noteError(new Error('Die vorige Erinnerungsprüfung hängt noch – Erinnerungen kommen gerade nicht an'));
    return;
  }
  const round = check();
  running = round;
  void round
    .then(
      () => {},
      () => {},
    )
    .finally(() => {
      if (running === round) running = null;
    });
  let timeout: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, fail) => {
    timeout = setTimeout(
      () => fail(new Error(`Erinnerungsprüfung dauerte länger als ${Math.round(limitMs / 1000)} s – ein Kalender antwortet nicht`)),
      limitMs,
    );
  });
  try {
    await Promise.race([round, limit]);
    checkError = null;
    lastOk = new Date().toISOString();
  } catch (e) {
    noteError(e);
  } finally {
    clearTimeout(timeout);
  }
}

function noteError(e: unknown) {
  const message = (e as Error).message.slice(0, 200); // begrenzt: geht an alle Eltern-Logins
  checkError = { since: checkError?.since ?? new Date().toISOString(), message, kind: errorKind(e) };
  console.warn(`Erinnerungen: ${message}`);
}
