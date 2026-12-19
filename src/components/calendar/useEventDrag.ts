// Termin lange gedrueckt halten und ziehen: verschieben (Mitte) oder Dauer aendern (unterer Rand).
import { useEffect, useRef, useState } from 'react';
import { changed, dayDeltaFor, dragResult, LONG_PRESS_MS, type DragMode } from '../../lib/drag';

export interface DragState {
  mode: DragMode;
  dx: number;
  dy: number;
  colW: number;
}

/** Laeuft gerade ein Ziehen? (Wischen zum Blaettern ignoriert dann die Geste) */
let active = false;
export const isDragging = () => active;

export function useEventDrag(opts: {
  enabled: boolean;
  start: Date;
  end: Date;
  hourPx: number;
  col: number;
  cols: number;
  onDrop: (start: Date, end: Date) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [drag, setDragState] = useState<DragState | null>(null);
  // letzter Stand auch ohne neues Rendern (schnelles Loslassen nach der letzten Bewegung)
  const latest = useRef<DragState | null>(null);
  const setDrag = (d: DragState | null) => {
    latest.current = d;
    setDragState(d);
  };
  const st = useRef<{ x: number; y: number; timer: number; mode: DragMode; colW: number; on: boolean; suppress: boolean } | null>(null);

  // Waehrend des Ziehens darf die Seite nicht scrollen (iOS: nur mit nicht-passivem touchmove abschaltbar)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const stop = (e: Event) => {
      if (st.current?.on) e.preventDefault();
    };
    el.addEventListener('touchmove', stop, { passive: false });
    el.addEventListener('contextmenu', stop);
    return () => {
      el.removeEventListener('touchmove', stop);
      el.removeEventListener('contextmenu', stop);
      // mitten im Halten/Ziehen verschwunden (z. B. neu geladen): Zeitgeber stoppen, sonst bliebe „zieht gerade“
      // stehen und Wischen zum Blättern ginge nicht mehr
      if (st.current) {
        window.clearTimeout(st.current.timer);
        if (st.current.on) active = false;
        st.current = null;
      }
    };
  }, []);

  const end = (commit: boolean) => {
    const s = st.current;
    if (!s) return;
    window.clearTimeout(s.timer);
    const d = latest.current;
    if (s.on && commit && d) {
      const r = dragResult(opts.start, opts.end, d.mode, d.dy, dayDeltaFor(d.dx, d.colW, opts.col, opts.cols), opts.hourPx);
      // nur gehalten, nicht bewegt: nichts speichern
      if (changed({ start: opts.start, end: opts.end }, r)) opts.onDrop(r.start, r.end);
    }
    st.current = s.on ? { ...s, on: false, suppress: true } : null;
    active = false;
    setDrag(null);
  };

  const handlers = {
    ref,
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!opts.enabled || e.button !== 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const mode: DragMode = rect.height >= 40 && e.clientY > rect.bottom - 16 ? 'resize' : 'move';
      const colW = e.currentTarget.parentElement?.getBoundingClientRect().width ?? rect.width;
      const el = e.currentTarget;
      const id = e.pointerId;
      st.current = {
        x: e.clientX,
        y: e.clientY,
        mode,
        colW,
        on: false,
        suppress: false,
        timer: window.setTimeout(() => {
          if (!st.current) return;
          st.current.on = true;
          active = true;
          try {
            el.setPointerCapture(id);
          } catch {
            /* Zeiger schon weg */
          }
          navigator.vibrate?.(10);
          setDrag({ mode, dx: 0, dy: 0, colW });
        }, LONG_PRESS_MS),
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = st.current;
      if (!s) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      // vor dem Halten bewegt ⇒ Scrollen/Wischen, kein Ziehen
      if (!s.on) {
        if (Math.hypot(dx, dy) > 8) {
          window.clearTimeout(s.timer);
          st.current = null;
        }
        return;
      }
      setDrag({ mode: s.mode, dx, dy, colW: s.colW });
    },
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
    /** Nach dem Ziehen nicht zusaetzlich das Formular oeffnen */
    onClickCapture: (e: React.MouseEvent) => {
      if (st.current?.suppress) {
        e.preventDefault();
        e.stopPropagation();
      }
      st.current = null;
    },
  };
  const preview = drag
    ? dragResult(opts.start, opts.end, drag.mode, drag.dy, dayDeltaFor(drag.dx, drag.colW, opts.col, opts.cols), opts.hourPx)
    : null;
  return { handlers, drag, preview, dayDelta: drag ? dayDeltaFor(drag.dx, drag.colW, opts.col, opts.cols) : 0 };
}
