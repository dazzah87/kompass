// Absturz in der App (rein): Meldung bauen und doppelte Meldungen derselben Ursache kurz hintereinander auslassen.
// Das Senden selbst macht src/components/ErrorBoundary.tsx (an den Kompass-Rechner, POST /api/client-error).

export interface CrashReport {
  message: string;
  stack: string;
  view: string;
  version: string;
}

/** Meldung aus einem beliebigen Fehler (auch Text oder undefined) */
export function crashReport(err: unknown, view: string, version: string): CrashReport {
  const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : 'Unbekannter Fehler');
  return { message: e.message.slice(0, 300), stack: (e.stack ?? '').slice(0, 2000), view, version };
}

/** Gleiche Meldung innerhalb dieser Zeit nur einmal senden */
export const SAME_CRASH_MS = 60_000;

/** Merkt sich, was zuletzt gemeldet wurde; `shouldSend` sagt, ob diese Meldung raus soll */
export function crashFilter(windowMs = SAME_CRASH_MS) {
  const last = new Map<string, number>();
  return (r: CrashReport, now = Date.now()) => {
    const key = `${r.view}|${r.message}`;
    const t = last.get(key);
    if (t !== undefined && now - t < windowMs) return false;
    last.set(key, now);
    return true;
  };
}

/** Wand-iPad heilt sich selbst: nach so vielen Sekunden auf der Fehlerseite neu laden */
export const AUTO_RELOAD_S = 60;
