import { useRef, useState } from 'react';

/** Knopf, der ein Popover aufklappt: nochmal Tippen klappt es wieder zu. Ob es offen war, merkt sich der Knopf schon
 *  beim Drücken – Safari schließt das native popover dort selbst („light dismiss“), bevor der Klick ankommt, und der
 *  Klick würde es sonst gleich wieder öffnen. Tastatur (kein Drücken) nimmt den Zustand beim Klick. */
export function usePopoverAnchor() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const openAtDown = useRef<boolean | null>(null);
  const onPointerDown = () => {
    openAtDown.current = anchor !== null;
  };
  const toggle = (e: { currentTarget: HTMLElement }) => {
    const wasOpen = openAtDown.current ?? anchor !== null;
    openAtDown.current = null;
    setAnchor(wasOpen ? null : e.currentTarget);
  };
  return { anchor, close: () => setAnchor(null), toggle, onPointerDown };
}
