// Was im Hintergrund nicht klappt (Kalender-Abo laedt nicht, Konto-Zugang abgelaufen) – fuer Punkt am Zahnrad und Hinweis.
import type { CalendarSource, SyncAccount } from './types.ts';

/** Ein Abo darf mal ausfallen (Netz, Anbieter); erst wenn es laenger nicht klappt, wird es gemeldet */
export const STALE_MS = 2 * 3600_000;
/** Verbundene Konten (Google/Microsoft/iCloud) gleichen jede Minute ab: 30 Min. ohne Erfolg sind schon auffällig */
export const ACCOUNT_STALE_MS = 30 * 60_000;

export interface Problem {
  id: string;
  /** reconnect = neu anmelden (Google/Microsoft); look = in Einstellungen → Kalender ansehen; data = → Verwaltung (Daten & Sicherung);
   *  account = → Konto (Geräte mit Erinnerungen); sleep = am Rechner beheben, info = nur Hinweis (beide ohne Knopf) */
  action: 'reconnect' | 'look' | 'data' | 'account' | 'sleep' | 'info';
  title: string;
  detail: string;
  provider?: 'google' | 'microsoft';
  memberId?: string | null;
}

/** Technische Meldung in Alltagssprache (Rest unveraendert) */
export function plain(msg: string): string {
  if (/\b404\b/.test(msg)) return 'Adresse nicht gefunden – Link prüfen oder neu einfügen';
  if (/\b(401|403)\b/.test(msg)) return 'Zugriff verweigert – Link evtl. abgelaufen';
  if (/timeout|zeitüberschreitung|ETIMEDOUT|ECONN|ENOTFOUND|fetch failed/i.test(msg)) return 'Server nicht erreichbar – später erneut versucht';
  return msg;
}

/** Ein Datumsformat für alle Hinweise, wie in den Listen der Einstellungen: „8. Dez., 14:00“ */
export const shortWhen = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleString('de-DE', { timeZone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const reconnect = (msg: string) => /neu verbinden|neu anmelden|abgelaufen/i.test(msg);
const since = (iso: string | null, now: number) => (iso ? now - Date.parse(iso) : Infinity);

/** Sicherung am zweiten Ort (server/offsite.ts) */
export interface BackupStatus {
  configured: boolean; dir: string | null; lastOkAt: string | null; lastError: string | null;
  /** db.json ließ sich zuletzt nicht speichern (server/store.ts) – unabhängig vom zweiten Ort */
  saveError?: string | null;
  /** Tägliche Sicherung in data/backups schlug zuletzt fehl (server/store.ts) */
  localError?: string | null;
  /** Beim Start war db.json defekt – Kompass hat diese Sicherung geladen (Änderungen seitdem fehlen evtl.) */
  restoredFrom?: string | null;
}
/** Länger als das ohne neue Sicherung ⇒ Hinweis (gesichert wird täglich) */
export const BACKUP_STALE_MS = 2 * 86_400_000;

/** Speichern klappt nicht (immer) – sonst nur wenn eingerichtet: Fehler oder seit 2 Tagen keine neue Sicherung */
export function backupProblem(s: BackupStatus | undefined, now = Date.now()): Problem | null {
  if (s?.saveError) return { id: 'save', action: 'data', title: 'Kompass kann gerade nicht speichern', detail: `Änderungen gehen beim nächsten Neustart von Kompass verloren. Ursache: ${s.saveError}` };
  if (s?.restoredFrom) return { id: 'restored', action: 'data', title: 'Daten aus einer Sicherung geladen', detail: `db.json war beim Start defekt. Kompass nutzt die Sicherung ${s.restoredFrom} – Änderungen danach fehlen evtl.` };
  if (s?.localError) return { id: 'local-backup', action: 'data', title: 'Tägliche Sicherung klappt nicht', detail: `Ohne neue Sicherung lässt sich ein Fehler in den Daten nicht mehr rückgängig machen. Ursache: ${s.localError}` };
  if (!s?.configured) return null;
  if (!s.lastError && since(s.lastOkAt, now) < BACKUP_STALE_MS) return null;
  return { id: 'backup', action: 'data', title: 'Sicherung am zweiten Ort klappt nicht', detail: s.lastError ?? 'Seit 2 Tagen keine neue Sicherung' };
}

export function findProblems(calendars: CalendarSource[], accounts: SyncAccount[], now = Date.now()): Problem[] {
  const out: Problem[] = [];
  for (const a of accounts) {
    if (!a.lastError) continue;
    const auth = reconnect(a.lastError) && a.provider !== 'caldav';
    if (!auth && since(a.lastSync, now) < ACCOUNT_STALE_MS) continue;
    out.push({
      id: `acc:${a.id}`, action: auth ? 'reconnect' : 'look', title: auth ? `${a.email}: Zugang abgelaufen` : `${a.email}: Abgleich klappt nicht`,
      detail: plain(a.lastError), ...(auth ? { provider: a.provider as 'google' | 'microsoft', memberId: a.memberId } : {}),
    });
  }
  for (const c of calendars) {
    if (!c.enabled || !c.lastError || c.provider === 'demo' || since(c.lastSync, now) < STALE_MS) continue;
    out.push({ id: `cal:${c.id}`, action: 'look', title: `„${c.account || c.name}“ lädt nicht`, detail: plain(c.lastError) });
  }
  return out;
}
