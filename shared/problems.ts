// Was im Hintergrund nicht klappt (Kalender-Abo laedt nicht, Konto-Zugang abgelaufen) – fuer Punkt am Zahnrad und Hinweis.
import type { CalendarSource, ErrorKind, SyncAccount } from './types.ts';

/** Ein Abo darf mal ausfallen (Netz, Anbieter); erst wenn es laenger nicht klappt, wird es gemeldet */
export const STALE_MS = 2 * 3600_000;
/** Verbundene Konten (Google/Microsoft/iCloud) gleichen jede Minute ab: 30 Min. ohne Erfolg sind schon auffällig */
export const ACCOUNT_STALE_MS = 30 * 60_000;

export interface Problem {
  id: string;
  /** reconnect = neu anmelden (Google/Microsoft); look = in Einstellungen → Kalender ansehen; data = → Verwaltung (Daten & Sicherung);
   *  account = → Konto (Geräte mit Erinnerungen); features = → Funktionen (Cookidoo); sleep = am Rechner beheben, info = nur Hinweis (beide ohne Knopf) */
  action: 'reconnect' | 'look' | 'data' | 'account' | 'features' | 'sleep' | 'info';
  title: string;
  detail: string;
  provider?: 'google' | 'microsoft';
  memberId?: string | null;
}

const PLAIN: Partial<Record<ErrorKind, string>> = {
  notFound: 'Adresse nicht gefunden, Link prüfen oder neu einfügen',
  denied: 'Zugriff verweigert, der Link ist vielleicht abgelaufen',
  network: 'Server nicht erreichbar, Kompass versucht es von selbst weiter',
};
/** Meldung in Alltagssprache: nach dem gespeicherten Grund (server/errorKind.ts), sonst der Text selbst */
export const plain = (msg: string, kind: ErrorKind | null | undefined) => (kind && PLAIN[kind]) || msg;

/** Nur für Daten von vor DB-Version 43 (Migration): Grund aus dem Text, wie die Hinweise ihn früher erraten haben */
export function kindFromText(msg: string): ErrorKind {
  if (/neu verbinden|neu anmelden|abgelaufen/i.test(msg)) return 'reconnect';
  if (/\b404\b/.test(msg)) return 'notFound';
  if (/\b(401|403)\b/.test(msg)) return 'denied';
  if (/timeout|zeitüberschreitung|ETIMEDOUT|ECONN|ENOTFOUND|fetch failed|nicht erreichbar/i.test(msg)) return 'network';
  return 'other';
}

/** Ein Datumsformat für alle Hinweise, wie in den Listen der Einstellungen: „8. Dez., 14:00“ */
export const shortWhen = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleString('de-DE', { timeZone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const since = (iso: string | null, now: number) => (iso ? now - Date.parse(iso) : Infinity);

/** Sicherung am zweiten Ort (server/offsite.ts) */
export interface BackupStatus {
  configured: boolean;
  dir: string | null;
  lastOkAt: string | null;
  lastError: string | null;
  /** db.json ließ sich zuletzt nicht speichern (server/store.ts) – unabhängig vom zweiten Ort */
  saveError?: string | null;
  /** Tägliche Sicherung in data/backups schlug zuletzt fehl (server/store.ts) */
  localError?: string | null;
  /** Beim Start war db.json defekt – Kompass hat diese Sicherung geladen (Änderungen seitdem fehlen evtl.) */
  restoredFrom?: string | null;
}
/** Länger als das ohne neue Sicherung ⇒ Hinweis (gesichert wird täglich) */
export const BACKUP_STALE_MS = 2 * 86_400_000;

/** Alle zutreffenden Hinweise zu Speichern und Sicherung (einer verdeckt nie die anderen): Speichern klappt nicht,
 *  aus Sicherung geladen, tägliche Sicherung klappt nicht – und wenn eingerichtet: zweiter Ort mit Fehler oder seit 2 Tagen ohne neue Sicherung */
export function backupProblems(s: BackupStatus | undefined, now = Date.now()): Problem[] {
  const out: Problem[] = [];
  if (s?.saveError) out.push(saveProblem(s.saveError));
  if (s?.restoredFrom)
    out.push({
      id: 'restored',
      action: 'data',
      title: 'Daten aus einer Sicherung geladen',
      detail: `db.json war beim Start defekt. Kompass nutzt die Sicherung ${s.restoredFrom} – Änderungen danach fehlen vielleicht.`,
    });
  if (s?.localError)
    out.push({
      id: 'local-backup',
      action: 'data',
      title: 'Tägliche Sicherung klappt nicht',
      detail: `Ohne neue Sicherung lässt sich ein Fehler in den Daten nicht mehr rückgängig machen. Ursache: ${s.localError}`,
    });
  if (s?.configured && (s.lastError || since(s.lastOkAt, now) >= BACKUP_STALE_MS)) {
    out.push({
      id: 'backup',
      action: 'data',
      title: 'Sicherung am zweiten Ort klappt nicht',
      detail: s.lastError ?? 'Seit 2 Tagen keine neue Sicherung',
    });
  }
  return out;
}

/** Der wichtigste Sicherungs-Hinweis (für die Kopfzeile eines Reiters) */
export const backupProblem = (s: BackupStatus | undefined, now = Date.now()): Problem | null => backupProblems(s, now)[0] ?? null;

/** Speichern klappt nicht: geht alle Eltern an (sie tragen sonst weiter ein); die Ursache nur für Verwalter */
export function saveProblem(cause: string | null): Problem {
  const detail = 'Änderungen gehen beim nächsten Neustart von Kompass verloren.';
  return {
    id: 'save',
    action: cause ? 'data' : 'info',
    title: 'Kompass kann gerade nicht speichern',
    detail: cause ? `${detail} Ursache: ${cause}` : `${detail} Bitte erst einmal nichts Neues eintragen und den Verwalter fragen.`,
  };
}

/** `absent`: liegt von dieser Quelle seit dem Start gar kein Stand vor (server/sourceStatus.ts)? Dann sofort melden –
 *  ihre Termine fehlen ganz, und „zuletzt geladen“ stammt noch von vor dem Neustart. */
export function findProblems(
  calendars: CalendarSource[],
  accounts: SyncAccount[],
  now = Date.now(),
  absent: (id: string) => boolean = () => false,
): Problem[] {
  const out: Problem[] = [];
  for (const a of accounts) {
    if (!a.lastError) continue;
    const auth = a.lastErrorKind === 'reconnect' && a.provider !== 'caldav';
    if (!auth && since(a.lastSync, now) < ACCOUNT_STALE_MS && !absent(a.id)) continue;
    out.push({
      id: `acc:${a.id}`,
      action: auth ? 'reconnect' : 'look',
      title: auth ? `${a.email}: Zugang abgelaufen` : `${a.email}: Abgleich klappt nicht`,
      detail: plain(a.lastError, a.lastErrorKind),
      ...(auth ? { provider: a.provider as 'google' | 'microsoft', memberId: a.memberId } : {}),
    });
  }
  for (const c of calendars) {
    if (!c.enabled || !c.lastError || c.provider === 'demo' || (since(c.lastSync, now) < STALE_MS && !absent(c.id))) continue;
    out.push({
      id: `cal:${c.id}`,
      action: 'look',
      title: `„${c.account || c.name}“ lädt nicht`,
      detail: plain(c.lastError, c.lastErrorKind),
    });
  }
  return out;
}

/** Einkaufsliste ⇄ Cookidoo (server/addons/cookidoo/service.ts) */
export interface CookidooHealth {
  reconnect: boolean;
  error: string | null;
  failingSince: string | null;
}
/** Anmeldung abgelaufen ⇒ sofort (der Abgleich ruht bis zum neuen Verbinden); andere Fehler erst nach 30 Min. ohne Erfolg */
export function cookidooProblem(h: CookidooHealth, now = Date.now()): Problem | null {
  if (h.reconnect)
    return {
      id: 'cookidoo',
      action: 'features',
      title: 'Cookidoo: Anmeldung abgelaufen',
      detail: 'Die Einkaufsliste gleicht nicht mehr ab – unter Funktionen → Cookidoo neu verbinden',
    };
  if (!h.error || since(h.failingSince, now) < ACCOUNT_STALE_MS) return null;
  return { id: 'cookidoo', action: 'features', title: 'Cookidoo: Abgleich klappt nicht', detail: h.error };
}

/** Schild „Cookidoo-Sync“ über der Einkaufsliste (für alle, auch das Wand-iPad): aus, läuft oder unterbrochen –
 *  unterbrochen nach denselben Regeln wie der Hinweis am Zahnrad (kurze Aussetzer bleiben still) */
export type CookidooBadge = 'off' | 'on' | 'paused';
export const cookidooBadge = (h: CookidooHealth & { connected: boolean }, now = Date.now()): CookidooBadge =>
  !h.connected ? 'off' : cookidooProblem(h, now) ? 'paused' : 'on';
