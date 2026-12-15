// Fenster als natives <dialog> (showModal): der Browser hält den Fokus im Fenster, macht den Rest der Seite für
// VoiceOver und Tab-Taste unerreichbar (inert), schließt mit Escape und gibt den Fokus danach zurück.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { lastModality, returnFocus, trackModality } from '../lib/focusReturn';

if (typeof window !== 'undefined') trackModality(window, document.documentElement);

/** Offene Fenster in Öffnungsreihenfolge (das letzte liegt oben) */
const openDialogs: HTMLDialogElement[] = [];
const listeners = new Set<() => void>();
const changed = () => {
  for (const l of listeners) l();
};

export function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const cb = useRef(onClose);
  useEffect(() => {
    cb.current = onClose;
  }, [onClose]);
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const openedWith = lastModality();
    if (!d.open) d.showModal();
    // showModal setzt den Fokus auf den ersten Knopf (meist „Schließen“); Reacts autoFocus kommt davor und geht
    // verloren. Feld mit data-autofocus (z. B. Titel bei „Neuer Termin“) danach gezielt fokussieren.
    d.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    openDialogs.push(d);
    changed();
    // Escape: React entscheidet, ob und wie geschlossen wird (z. B. erst Rückfrage) – nicht der Browser
    const cancel = (e: Event) => {
      e.preventDefault();
      cb.current();
    };
    // trotzdem vom Browser geschlossen (Chrome schließt nach mehrfachem Escape ohne Rückfrage): Zustand nachziehen
    const closed = () => cb.current();
    d.addEventListener('cancel', cancel);
    d.addEventListener('close', closed);
    return () => {
      d.removeEventListener('cancel', cancel);
      d.removeEventListener('close', closed);
      if (d.open) d.close();
      openDialogs.splice(openDialogs.indexOf(d), 1);
      changed();
      // Fokus zurück zum Knopf, der das Fenster geöffnet hat (falls es ihn noch gibt); per Finger geöffnet ohne Ring
      if (opener?.isConnected && !opener.closest('[inert]')) returnFocus(opener, openedWith);
    };
  }, []);
  return ref;
}

/** Oberstes offenes Fenster – Menüs, Meldungen und das Ruhebild gehören dort hinein, sonst lägen sie darunter
 *  und wären (inert) nicht antippbar. Ohne offenes Fenster: <body>. Schließt ein Fenster, wandern sie mit
 *  (z. B. „Rückgängig“ nach Löschen im Fenster: die Meldung entsteht, während das Fenster noch offen ist). */
export function useTopLayerHost(): HTMLElement {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => openDialogs.at(-1) ?? document.body,
  );
}
