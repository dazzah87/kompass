// Fehler beim Speichern sichtbar machen: jede Änderung, die schiefgeht, meldet sich unten als Hinweis – außer die
// Stelle zeigt den Fehler selbst (meta.errorShown, z. B. rot im Formular). Angehängt an den QueryClient (src/main.tsx).
import { ApiError } from '../apiClient';
import { REACH_HINT } from './contact';

declare module '@tanstack/react-query' {
  interface Register {
    /** errorShown: die Stelle zeigt den Fehler selbst – kein zusätzlicher Hinweis unten */
    mutationMeta: { errorShown?: boolean };
  }
}

/** Fehler für Menschen: Meldung des Servers, Netzfehler als „antwortet nicht“, sonst allgemein */
export const errMsg = (e: unknown) =>
  e instanceof ApiError
    ? e.message
    : e instanceof TypeError
      ? `Der Kompass-Rechner antwortet nicht. ${REACH_HINT} Dann gleich noch einmal versuchen.`
      : 'Das hat nicht geklappt. Bitte noch einmal tippen.';

/** PIN-Abfrage abgebrochen: der Nutzer hat selbst „nein“ gesagt, das ist kein Fehler */
const pinCancelled = (e: ApiError) => e.status === 403 && (e.data as { pin?: boolean } | undefined)?.pin === true;

/** Text des Hinweises nach einer fehlgeschlagenen Änderung, oder null (zeigt die Stelle selbst / kein echter Fehler) */
export function mutationErrorText(e: unknown, meta: { errorShown?: boolean } | undefined): string | null {
  if (meta?.errorShown) return null;
  // abgemeldet: die Anmeldung erscheint ohnehin (src/main.tsx)
  if (e instanceof ApiError && (e.status === 401 || pinCancelled(e))) return null;
  return `Nicht gespeichert – ${errMsg(e)}`;
}
