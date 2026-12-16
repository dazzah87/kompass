// Anmeldung eines Handys läuft ab (rein): Erinnerungen dorthin enden dann still. Darum vorher Bescheid geben –
// 7 Tage und 1 Tag vorher, jeweils um 18 Uhr (wie die übrigen Abend-Hinweise). Einmal Kompass öffnen verlängert die
// Anmeldung (server/auth.ts), dann verschiebt sich der Termin und es kommt nichts mehr.
import type { PushMessage } from './reminders.ts';
import { addDay, localDay, zonedTime } from './zone.ts';

export const EXPIRY_NOTICE_DAYS = [7, 1] as const;
const DAY = 86_400_000;

/** Fällt in (last, now] ein Hinweis-Zeitpunkt? Dann die Zahl der Tage (7 oder 1), sonst null */
export function expiryNoticeDue(expiresAt: string, last: number, now: number, tz: string): number | null {
  const end = Date.parse(expiresAt);
  if (!Number.isFinite(end)) return null;
  for (const days of EXPIRY_NOTICE_DAYS) {
    const at = zonedTime(localDay(end - days * DAY, tz), '18:00', tz);
    if (at > last && at <= now && at < end) return days;
  }
  return null;
}

/** Nachricht ans betroffene Gerät selbst */
export function expiryMessage(expiresAt: string, now: number, tz: string): PushMessage {
  const end = Date.parse(expiresAt);
  const day = localDay(end, tz);
  const when =
    day === addDay(localDay(now, tz), 1)
      ? 'morgen'
      : `am ${new Date(end).toLocaleDateString('de-DE', { timeZone: tz, day: 'numeric', month: 'numeric' })}`;
  return {
    title: 'Bitte Kompass einmal öffnen',
    body: `Die Anmeldung auf diesem Gerät läuft ${when} ab – danach kommen hier keine Erinnerungen mehr. Einmal öffnen genügt.`,
    url: '/',
    tag: 'anmeldung',
  };
}
