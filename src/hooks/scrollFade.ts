// Scrollfläche mit Hinweis unten (Klasse `more-below`, Ausblenden in components.css), z. B. lange Spalten der Aufgaben-Tafel.
import { useEffect, useRef } from 'react';
import { hasMoreBelow } from '../lib/scrollFade';

export function useScrollFade<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => el.classList.toggle('more-below', hasMoreBelow(el.scrollTop, el.clientHeight, el.scrollHeight));
    update();
    el.addEventListener('scroll', update, { passive: true });
    // Größe der Fläche (Drehen, Fenster) und Inhalt (Aufgabe dazu, abgehakt) ändern sich ohne Scrollen
    const size = new ResizeObserver(update);
    size.observe(el);
    const content = new MutationObserver(update);
    content.observe(el, { childList: true, subtree: true });
    return () => { el.removeEventListener('scroll', update); size.disconnect(); content.disconnect(); };
  }, []);
  return ref;
}
