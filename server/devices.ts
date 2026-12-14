// „Version je Gerät“ (Einstellungen → Verwaltung → Zustand): App-Stand merken, den die App bei jeder Anfrage meldet.
import { APP_TAG } from '../shared/app.ts';
import type { DeviceStatus } from '../shared/types.ts';
import { deviceName } from '../shared/reminders.ts';
import { getDb, saveLater, type Session } from './store.ts';

/** Als App oder im Browser geöffnet – nur im Speicher je Sitzung (meldet die App bei jeder Anfrage, kein Datenfeld) */
const modes = new Map<string, boolean>();

/** Gemeldeten Stand übernehmen – nur gültige Angaben, nur Browser-Sitzungen, geschrieben nur bei einer Änderung. */
export function noteApp(s: Session, tag: string | undefined, ua: string | undefined, mode?: string): boolean {
  if (s.kind === 'session' && (mode === 'app' || mode === 'browser')) modes.set(s.id, mode === 'app');
  if (s.kind !== 'session' || !tag || !APP_TAG.test(tag)) return false;
  const device = deviceName(ua ?? '');
  if (s.app === tag && s.device === device) return false;
  s.app = tag;
  s.device = device;
  saveLater(); // reiner Statuswert: kein sofortiges Schreiben, kein Live-Sync
  return true;
}

/** Alle angemeldeten Geräte (ohne API-Schlüssel), zuletzt aktive zuerst. Nur Anzeigedaten, keine Tokens. */
export function deviceList(currentId: string): DeviceStatus[] {
  const { sessions, users, pushSubs } = getDb();
  const out: DeviceStatus[] = [];
  for (const id of modes.keys()) if (!sessions.some((s) => s.id === id)) modes.delete(id); // abgemeldete vergessen
  for (const s of sessions) {
    const u = users.find((x) => x.id === s.userId);
    if (s.kind !== 'session' || !u) continue;
    out.push({
      id: s.id,
      user: u.displayName || u.username,
      role: u.role,
      device: s.device ?? null,
      lastSeenAt: s.lastSeenAt,
      app: s.app ?? null,
      current: s.id === currentId,
      installed: modes.get(s.id) ?? null,
      push: pushSubs.some((p) => p.sessionId === s.id),
    });
  }
  return out.sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}
