// Typ für den Hono-Kontext (eigene Datei, damit auth.ts und elevation.ts sich nicht gegenseitig importieren).
import type { UserPrivate } from '../shared/types.ts';
import type { Session } from './schema.ts';

/** parentAct: Wand-iPad hat gerade etwas getan, das den Eltern-Modus braucht (nur das verlängert ihn) */
export type Env = { Variables: { user: UserPrivate; session: Session; parentAct?: boolean } };
