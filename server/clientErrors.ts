// Abstürze in der App (Fehlergrenze, src/components/ErrorBoundary.tsx) landen im Server-Log – bleibt auf dem Rechner.
// Rein bis auf die Ausgabe: Bremse je Sitzung, Text kürzen und von Steuerzeichen befreien.
import { cleanText } from '../shared/text.ts';

/** höchstens so viele Meldungen je Sitzung und Zeitfenster – eine Schleife flutet das Log nicht */
export const REPORT_LIMIT = 10;
export const REPORT_WINDOW_MS = 10 * 60_000;

const buckets = new Map<string, { start: number; count: number }>();

/** Darf diese Sitzung jetzt melden? Zählt mit. */
export function allowReport(sessionId: string, now = Date.now()): boolean {
  const b = buckets.get(sessionId);
  if (!b || now - b.start > REPORT_WINDOW_MS) {
    buckets.set(sessionId, { start: now, count: 1 });
    return true;
  }
  b.count++;
  return b.count <= REPORT_LIMIT;
}
export const resetReports = () => buckets.clear();

export interface ClientError {
  message?: string;
  stack?: string;
  view?: string;
  version?: string;
}

/** Eine Zeile fürs Log: Gerät, Bereich, Meldung, gekürzter Ablauf (keine Familiendaten – nur Programmtext) */
export function logLine(e: ClientError, who: string, now = new Date()): string {
  const stack = cleanText((e.stack ?? '').split('\n').slice(0, 6).join(' | '), 800);
  return `[app-fehler] ${now.toISOString()} ${cleanText(who, 60)} · ${cleanText(e.view, 30) || '?'} · v${cleanText(e.version, 20) || '?'} · ${cleanText(e.message, 300) || 'unbekannt'}${stack ? ` · ${stack}` : ''}`;
}
