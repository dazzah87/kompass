// Einstellungen → Verwaltung → Zustand: reine Auswertung (Gerät aktuell? Sicherung frisch?) – Anzeige in StatusSettings.tsx.
import { daysUntilHidden, type FeatureUsage } from '../../shared/featureUse';
import { BACKUP_STALE_MS } from '../../shared/problems';
import type { DeviceStatus } from '../../shared/types';
import { fromTag, mismatch, versionLabel, type Build } from './version';

/** ok = gleicher Stand wie der Server · old = anderer Stand (neu laden) · unknown = noch nicht gemeldet */
export type DeviceState = 'ok' | 'old' | 'unknown';

export function deviceState(app: string | null, server: Partial<Build> | undefined): DeviceState {
  if (!app || !server?.version) return 'unknown';
  return mismatch(fromTag(app), server) ? 'old' : 'ok';
}

/** „Wand-iPad“ für das Login der Wand, sonst die Geräteart (iPad, iPhone, Mac …) */
export const deviceLabel = (d: Pick<DeviceStatus, 'role' | 'device'>) => (d.role === 'display' ? 'Wand-iPad' : (d.device ?? 'Gerät'));

/** Was unter dem Gerät steht: Stand der App, bei „old“ mit Handlungshinweis */
export function appText(app: string | null, state: DeviceState): string {
  if (!app) return 'Stand noch nicht gemeldet – meldet sich beim nächsten Öffnen';
  const label = versionLabel(fromTag(app));
  return state === 'old' ? `${label} – veraltet, am Gerät neu laden` : label;
}

/** Tägliche Sicherung zu alt (oder noch keine)? Gesichert wird beim ersten Speichern eines Tages. */
export const localBackupStale = (at: string | null, now = Date.now()) => !at || now - Date.parse(at) > BACKUP_STALE_MS;

/** „als App · Erinnerungen an“ – wie das Gerät Kompass öffnet und ob Push an ist (leer, solange nichts gemeldet) */
export function deviceExtras(d: Pick<DeviceStatus, 'installed' | 'push'>): string {
  const parts = [d.installed === true ? 'als App' : d.installed === false ? 'im Browser' : '', d.push ? 'Erinnerungen an' : ''];
  return parts.filter(Boolean).join(' · ');
}

const ago = (last: string, today: string) => {
  const n = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${last}T12:00:00Z`)) / 86_400_000);
  return n <= 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`;
};
const dayText = (day: string) => `${Number(day.slice(8))}.${Number(day.slice(5, 7))}.`;

/** Nutzung eines Bereichs: Zustand (Messing, wenn er bald ausgeblendet wird) und Text darunter */
export function usageText(u: FeatureUsage, today: string): { state: DeviceState; text: string } {
  if (!u.on)
    return {
      state: 'unknown',
      text: u.hiddenOn ? `Aus – am ${dayText(u.hiddenOn)} von Kompass ausgeblendet (vier Wochen nicht benutzt)` : 'Aus',
    };
  if (u.inUse) return { state: 'ok', text: 'Wird gerade gebraucht (z. B. in „Mein Tag“) – bleibt eingeblendet' };
  if (!u.lastUsed) return { state: 'ok', text: 'Noch nicht benutzt – die vier Wochen beginnen jetzt' };
  const left = daysUntilHidden(u.lastUsed, today);
  const soon =
    left === 0
      ? 'wird jetzt ausgeblendet'
      : left === 1
        ? 'ohne Benutzung morgen ausgeblendet'
        : `ohne Benutzung in ${left} Tagen ausgeblendet`;
  return { state: left <= 7 ? 'old' : 'ok', text: `Zuletzt benutzt: ${ago(u.lastUsed, today)} · ${soon}` };
}

/** Zusammenfassung einer Gruppe im „Zustand“: erst das Urteil, die Zeilen klappen auf. Achtung geht vor „noch unbekannt“. */
export function groupState(states: readonly DeviceState[]): { state: DeviceState; text: string } {
  const old = states.filter((s) => s === 'old').length;
  if (old) return { state: 'old', text: old === 1 ? '1 Hinweis' : `${old} Hinweise` };
  const open = states.filter((s) => s === 'unknown').length;
  if (open) return { state: 'unknown', text: `Keine Probleme, ${open} noch offen` };
  return { state: 'ok', text: 'Alles in Ordnung' };
}
