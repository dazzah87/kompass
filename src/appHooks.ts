// Kleine App-weite Hooks, ausgelagert aus App.tsx (Meldungen, Leerlauf, Rueckkehr von der Anmeldung).
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Toast } from './ctx';
import { dayKey } from './lib/date';
import { DAY_QUERIES, dayChanged } from './lib/dayChange';

/** Kurze Meldung unten (6 s), optional mit „Rueckgaengig“. Eigener kleiner Speicher statt Zustand in App: eine Meldung
 *  zeichnet nur die Meldung neu, nicht die ganze App (useToast liest ihn, z. B. in ToastHost). */
let current: Toast | null = null;
let timer: number | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
export const hideToast = () => { window.clearTimeout(timer); current = null; emit(); };
export const showToast = (t: Toast) => {
  current = t;
  window.clearTimeout(timer);
  timer = window.setTimeout(hideToast, 6000);
  emit();
};
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useToast = () => useSyncExternalStore(subscribe, () => current);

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

/** Rueckkehr von der Google/Microsoft-Anmeldung (#/settings?sync=ok|Fehlertext) und von Sonos/Home Connect (?home=…) */
export function useSyncReturn(show: (t: Toast) => void) {
  useEffect(() => {
    const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
    const r = q.get('sync');
    const h = q.get('home'); // Rückkehr von Sonos/Home Connect (Bereich „Home“)
    if (!r && !h) return;
    if (r) show({ text: r === 'ok' ? '✓ Kalender verbunden' : `Kalender nicht verbunden: ${r}. Bitte noch einmal versuchen.` });
    else show({ text: h === 'ok' ? '✓ Verbunden' : `Nicht verbunden: ${h}` });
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
