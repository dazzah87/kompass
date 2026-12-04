// Tastatur (iPad mit Tastatur, Mac): Escape schliesst Fenster, Menues und „Mein Tag“.
import { useEffect, useRef } from 'react';

/** Nur das zuletzt geoeffnete Fenster reagiert (z. B. Menue ueber einem Fenster) */
const stack: symbol[] = [];

export function useEscape(onClose: () => void) {
  const cb = useRef(onClose);
  useEffect(() => { cb.current = onClose; }, [onClose]);
  useEffect(() => {
    const me = Symbol('escape');
    stack.push(me);
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || stack.at(-1) !== me) return;
      e.preventDefault();
      cb.current();
    };
    window.addEventListener('keydown', on);
    return () => { window.removeEventListener('keydown', on); stack.splice(stack.indexOf(me), 1); };
  }, []);
}
