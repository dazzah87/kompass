// Kleine App-weite Hooks, ausgelagert aus App.tsx (Meldungen, Leerlauf, Rueckkehr von der Anmeldung).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Toast } from './ctx';
import { dayKey } from './lib/date';
import { DAY_QUERIES, dayChanged } from './lib/dayChange';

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
    // auch Tippen auf einer Tastatur zählt (sonst schließt sich nach 5 Min. ein halb ausgefülltes Formular)
    window.addEventListener('pointerdown', reset, { passive: true });
    window.addEventListener('keydown', reset, { passive: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', reset);
      window.removeEventListener('keydown', reset, { capture: true });
      window.clearTimeout(idle.current);
    };
  }, [minutes, onIdle]);
}

/** Rueckkehr von der Google/Microsoft-Anmeldung: #/settings?sync=ok|Fehlertext */
export function useSyncReturn(show: (t: Toast) => void) {
  useEffect(() => {
    const r = new URLSearchParams(location.hash.split('?')[1] ?? '').get('sync');
    if (!r) return;
    show({ text: r === 'ok' ? '✓ Kalender verbunden' : `Kalender nicht verbunden: ${r}. Bitte noch einmal versuchen.` });
    history.replaceState(null, '', '#/settings');
  }, [show]);
}

/** Tagwechsel: `now` kommt minütlich (und beim Aufwachen des Geräts); ist ein neuer Tag da, werden Aufgaben, Sterne und
 *  Termine neu geladen und `onNewDay(vorheriger Tag)` gerufen (z. B. Kalender von „gestern“ auf „heute“). */
export function useDayChange(now: Date, onNewDay: (prevDay: string) => void) {
  const qc = useQueryClient();
  const day = useRef(dayKey(now));
  useEffect(() => {
    if (!dayChanged(day.current, now)) return;
    const prev = day.current;
    day.current = dayKey(now);
    for (const key of DAY_QUERIES) void qc.invalidateQueries({ queryKey: [key] });
    onNewDay(prev);
  }, [now, qc, onNewDay]);
}
