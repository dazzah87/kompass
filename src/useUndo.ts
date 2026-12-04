// React-Anbindung fuer den gemeinsamen Rueckgaengig-Ablauf (src/lib/undo.ts) – ueberall gleich: Meldung unten + „Rückgängig“.
import { useSyncExternalStore } from 'react';
import { useApp } from './ctx';
import { createUndoQueue } from './lib/undo';

export const undoQueue = createUndoQueue();
if (typeof window !== 'undefined') {
  // Seite wird verlassen oder in den Hintergrund geschickt: Ausstehendes jetzt ausfuehren
  window.addEventListener('pagehide', undoQueue.flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') undoQueue.flush(); });
}

/** Schluessel, die gerade „geloescht, aber noch rueckgaengig machbar“ sind */
export const useUndoKeys = () => useSyncExternalStore(undoQueue.subscribe, undoQueue.keys);

export function useUndo() {
  const { toast } = useApp();
  const keys = useUndoKeys();
  return {
    /** Ausblenden, nach 6 s ausfuehren (z. B. Loeschen) */
    later: (key: string, text: string, commit: () => unknown) => toast({ text, undo: undoQueue.defer(key, commit) }),
    /** Schon geschehen; Rueckgaengig = Gegenaktion (z. B. alte Uhrzeit wiederherstellen) */
    after: (text: string, revert?: () => unknown) => toast({ text, undo: revert ? () => void revert() : undefined }),
    hidden: (key: string) => keys.has(key),
    keys,
  };
}
