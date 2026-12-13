// Vorwarnung ans Handy selbst, bevor seine Anmeldung abläuft (danach enden dort die Erinnerungen): 7 Tage und
// 1 Tag vorher um 18 Uhr (shared/sessionExpiry.ts). Teil der minütlichen Prüfrunde (service.ts).
import { expiryMessage, expiryNoticeDue } from '../../shared/sessionExpiry.ts';
import { TZ } from '../config.ts';
import type { PushSub } from '../schema.ts';
import { getDb } from '../store.ts';
import { sendTo } from './send.ts';

export function expiryNotices(subs: PushSub[], last: number, now: number): Promise<number>[] {
  const sessions = getDb().sessions;
  return subs.flatMap((sub) => {
    const exp = sessions.find((s) => s.id === sub.sessionId)?.expiresAt;
    if (!exp || expiryNoticeDue(exp, last, now, TZ) === null) return [];
    return [sendTo(sub, expiryMessage(exp, now, TZ), 86_400).then((r) => (r === 'ok' ? 1 : 0))];
  });
}
