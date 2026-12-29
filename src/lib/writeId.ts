// Schlüssel gegen Doppelanlage: Kommt auf „Anlegen“ keine Antwort, kann es trotzdem angekommen sein. Der nächste Versuch schickt
// denselben Schlüssel, der Server (server/writeId.ts) legt dann nichts ein zweites Mal an.
import { ApiError } from '../apiClient';

/** getRandomValues statt randomUUID – geht auch ohne https (Wand-iPad im Heimnetz) */
export const newWriteId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

/** So lange gilt dieselbe Eingabe nach einem Verbindungsfehler als neuer Versuch, danach als neuer Wunsch */
export const KEEP_MS = 3 * 60_000;
/** Ohne Antwort vom Kompass-Server: Netz weg, Zeitlimit oder Störung dazwischen (5xx) */
const unanswered = (e: unknown) => !(e instanceof ApiError) || e.status >= 500;

/** Aufruf mit Schlüssel: nach einem Verbindungsfehler bekommt dieselbe Eingabe denselben, sonst jede ihren eigenen */
export function repeatable<A extends unknown[], R>(send: (writeId: string, ...a: A) => Promise<R>) {
  const open = new Map<string, { id: string; at: number }>();
  return async (...a: A): Promise<R> => {
    const input = JSON.stringify(a);
    const last = open.get(input);
    open.delete(input); // herausnehmen: zwei gleiche gleichzeitig sind zwei Wünsche
    const id = last && Date.now() - last.at < KEEP_MS ? last.id : newWriteId();
    try {
      return await send(id, ...a);
    } catch (e) {
      if (unanswered(e)) open.set(input, { id, at: Date.now() });
      throw e;
    }
  };
}
