// Kleine App-weite Hooks, ausgelagert aus App.tsx (Meldungen, Leerlauf, Rueckkehr von der Anmeldung).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Toast } from './ctx';

/** Kurze Meldung unten (6 s), optional mit „Rueckgaengig“ */
export function useToast() {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((t: Toast) => {
    setToast(t);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 6000);
  }, []);
  return { toast, show, hide: () => setToast(null) };
}

/** Wand-Display: nach `minutes` ohne Beruehrung `onIdle` ausfuehren (0 = aus). */
export function useIdle(minutes: number, onIdle: () => void) {
  const idle = useRef<number | undefined>(undefined);
  useEffect(() => {
    const reset = () => {
      window.clearTimeout(idle.current);
      if (minutes) idle.current = window.setTimeout(onIdle, minutes * 60_000);
    };
    reset();
    window.addEventListener('pointerdown', reset, { passive: true });
    return () => { window.removeEventListener('pointerdown', reset); window.clearTimeout(idle.current); };
  }, [minutes, onIdle]);
}

/** Rueckkehr von der Google/Microsoft-Anmeldung: #/settings?sync=ok|Fehlertext */
export function useSyncReturn(show: (t: Toast) => void) {
  useEffect(() => {
    const r = new URLSearchParams(location.hash.split('?')[1] ?? '').get('sync');
    if (!r) return;
    show({ text: r === 'ok' ? '✓ Kalender verbunden' : `Verbindung fehlgeschlagen: ${r}` });
    history.replaceState(null, '', '#/settings');
  }, [show]);
}
