// Schlüssel gegen Doppelanlage: Die App schickt `writeId` mit und bei erneutem Senden (Antwort ging verloren) denselben noch einmal.
import { createHash } from 'node:crypto';
import { uid } from './store.ts';

const WRITE_ID = /^[a-z0-9-]{16,64}$/i;
/** Brauchbarer Schlüssel aus der Anfrage, sonst undefined (dann wird wie ohne Schlüssel angelegt) */
export const parseWriteId = (v: unknown) => (typeof v === 'string' && WRITE_ID.test(v) ? v : undefined);

/** id des neuen Eintrags. Mit Schlüssel immer dieselbe: gibt es sie schon, kam der erste Versuch an. So braucht es keine
 *  eigene Liste, und es gilt auch nach einem Neustart. Je Login verschieden – niemand trifft damit Einträge anderer. */
export const idFor = (v: unknown, ...scope: string[]) => {
  const key = parseWriteId(v);
  return key
    ? createHash('sha256')
        .update([...scope, key].join('\n'))
        .digest('hex')
        .slice(0, 24)
    : uid();
};
