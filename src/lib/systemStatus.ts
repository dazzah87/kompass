// Einstellungen → Verwaltung → Zustand: reine Auswertung (Gerät aktuell? Sicherung frisch?) – Anzeige in StatusSettings.tsx.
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
