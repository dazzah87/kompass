// Überlagerungen und Hinweise: Menü am Knopf (natives popover), Meldung unten, Warnung im Formular
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { hideToast, useToast } from '../appHooks';
import { overlay } from './ui';

/** Kleines Menü am Knopf: natives popover (oberste Ebene, Esc und Tippen daneben schließen), Lage per CSS Anchor
 *  Positioning am Knopf – klappt am Rand des Bildschirms selbst um (forms.css). */
export function Popover({ anchor, onClose, children, className, up }: {
  anchor: HTMLElement | null; onClose: () => void; children: ReactNode; className?: string; up?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.showPopover({ source: anchor ?? undefined });
    // Tastatur/VoiceOver: Fokus ins Menü, beim Schließen zurück zum Knopf
    el.querySelector<HTMLElement>('button, a[href], input')?.focus({ preventScroll: true });
    const onToggle = (e: ToggleEvent) => { if (e.newState === 'closed') close.current(); };
    el.addEventListener('toggle', onToggle);
    return () => {
      el.removeEventListener('toggle', onToggle);
      if (el.matches(':popover-open')) el.hidePopover();
      if (anchor?.isConnected) anchor.focus({ preventScroll: true });
    };
  }, [anchor]);
  return overlay(<div ref={ref} popover="auto" className={`popover${up ? ' up' : ''} ${className ?? ''}`}>{children}</div>);
}

/** Meldung unten am Bildschirm, optional mit "Rueckgaengig". VoiceOver hört sie über ariaNotify: eine Live-Region,
 *  die erst mit dem Text entsteht, wird oft nicht angesagt. */
export function ToastBar({ text, onUndo, onClose }: { text: string; onUndo?: () => void; onClose: () => void }) {
  const undo = Boolean(onUndo);
  useEffect(() => { document.ariaNotify?.(undo ? `${text}. Rückgängig möglich.` : text); }, [text, undo]);
  return overlay(
    <div className="toast">
      <span>{text}</span>
      {onUndo && <button className="btn sm" onClick={() => { onClose(); onUndo(); }}>Rückgängig</button>}
    </div>
  );
}

/** Warnung im Formular: Symbol, fetter Kernsatz, danach die Erklärung */
export function WarnNote({ title, children, alert, testId }: { title: string; children?: ReactNode; alert?: boolean; testId?: string }) {
  return (
    <div className="note warn" role={alert ? 'alert' : 'status'} data-testid={testId}>
      <AlertTriangle size={15} aria-hidden /> <b>{title}</b>{children ? <> {children}</> : null}
    </div>
  );
}

/** Meldung unten: liest den Meldungs-Speicher selbst, damit eine Meldung nicht die ganze App neu zeichnet */
export function ToastHost() {
  const toast = useToast();
  return toast && <ToastBar text={toast.text} onUndo={toast.undo} onClose={hideToast} />;
}
