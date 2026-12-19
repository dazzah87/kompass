// Überlagerungen und Hinweise: Menü am Knopf (natives popover), Meldung unten, Warnung im Formular
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { hideToast, useToast } from '../appHooks';
import { overlay } from './ui';
import { hasNativePopover, placePopover } from '../lib/popoverPlace';

/** Kleines Menü am Knopf: natives popover (oberste Ebene, Esc und Tippen daneben schließen), Lage per CSS Anchor
 *  Positioning am Knopf – klappt am Rand des Bildschirms selbst um (forms.css). */
export function Popover({
  anchor,
  onClose,
  children,
  className,
  up,
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  up?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!hasNativePopover(el)) return legacyPopover(el, anchor, up, () => close.current());
    el.showPopover({ source: anchor ?? undefined });
    // Tastatur/VoiceOver: Fokus ins Menü, beim Schließen zurück zum Knopf
    el.querySelector<HTMLElement>('button, a[href], input')?.focus({ preventScroll: true });
    const onToggle = (e: ToggleEvent) => {
      if (e.newState === 'closed') close.current();
    };
    el.addEventListener('toggle', onToggle);
    return () => {
      el.removeEventListener('toggle', onToggle);
      if (el.matches(':popover-open')) el.hidePopover();
      if (anchor?.isConnected) anchor.focus({ preventScroll: true });
    };
  }, [anchor, up]);
  return overlay(
    <div ref={ref} popover="auto" className={`popover${up ? ' up' : ''} ${className ?? ''}`}>
      {children}
    </div>,
  );
}

/** Safari vor iPadOS 17 kennt kein popover, 17/18 kein position-area (hasNativePopover): Menü fest am Knopf
 *  platzieren, Tippen daneben und Esc schließen. Gibt das Aufräumen zurück. */
function legacyPopover(el: HTMLElement, anchor: HTMLElement | null, up: boolean | undefined, onClose: () => void) {
  el.removeAttribute('popover'); // sonst blendet ein Browser mit halber Unterstützung es aus
  el.classList.add('legacy');
  if (anchor)
    Object.assign(
      el.style,
      Object.fromEntries(
        Object.entries(placePopover(anchor.getBoundingClientRect(), el.offsetWidth, el.offsetHeight, innerWidth, innerHeight, up)).map(
          ([k, v]) => [k, `${v}px`],
        ),
      ),
    );
  const outside = (e: Event) => {
    const t = e.target as Node;
    if (!el.contains(t) && !anchor?.contains(t)) onClose();
  };
  const esc = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  };
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('keydown', esc);
  return () => {
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', esc);
  };
}

/** Meldung unten am Bildschirm, optional mit "Rueckgaengig". VoiceOver hört sie über ariaNotify: eine Live-Region,
 *  die erst mit dem Text entsteht, wird oft nicht angesagt. */
export function ToastBar({ text, onUndo, onClose }: { text: string; onUndo?: () => void; onClose: () => void }) {
  const undo = Boolean(onUndo);
  useEffect(() => {
    document.ariaNotify?.(undo ? `${text}. Rückgängig möglich.` : text);
  }, [text, undo]);
  return overlay(
    <div className="toast">
      <span>{text}</span>
      {onUndo && (
        <button
          className="btn sm"
          onClick={() => {
            onClose();
            onUndo();
          }}
        >
          Rückgängig
        </button>
      )}
    </div>,
  );
}

/** Warnung im Formular: Symbol, fetter Kernsatz, danach die Erklärung */
export function WarnNote({ title, children, alert, testId }: { title: string; children?: ReactNode; alert?: boolean; testId?: string }) {
  return (
    <div className="note warn" role={alert ? 'alert' : 'status'} data-testid={testId}>
      <AlertTriangle size={16} aria-hidden /> <b>{title}</b>
      {children ? <> {children}</> : null}
    </div>
  );
}

/** Meldung unten: liest den Meldungs-Speicher selbst, damit eine Meldung nicht die ganze App neu zeichnet */
export function ToastHost() {
  const toast = useToast();
  return toast && <ToastBar text={toast.text} onUndo={toast.undo} onClose={hideToast} />;
}
