// Was im Hintergrund nicht klappt (Kalender-Abo laedt nicht, Konto-Zugang abgelaufen) – fuer Punkt am Zahnrad und Hinweis.
import type { CalendarSource, SyncAccount } from './types.ts';

/** Ein Abo darf mal ausfallen (Netz, Anbieter); erst wenn es laenger nicht klappt, wird es gemeldet */
export const STALE_MS = 2 * 3600_000;

export interface Problem {
  id: string;
  /** reconnect = neu anmelden (Google/Microsoft); look = in Einstellungen → Familie ansehen */
  action: 'reconnect' | 'look';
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

const reconnect = (msg: string) => /neu verbinden|neu anmelden|abgelaufen/i.test(msg);
const since = (iso: string | null, now: number) => (iso ? now - Date.parse(iso) : Infinity);

export function findProblems(calendars: CalendarSource[], accounts: SyncAccount[], now = Date.now()): Problem[] {
  const out: Problem[] = [];
  for (const a of accounts) {
    if (!a.lastError) continue;
    const auth = reconnect(a.lastError) && a.provider !== 'caldav';
    if (!auth && since(a.lastSync, now) < STALE_MS) continue;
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
