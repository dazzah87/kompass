// Leiste am iPad: Das ruhige Feld hinter dem offenen Bereich gleitet beim Wechsel vom alten zum neuen Punkt. Wo es ruht, steht
// allein im Stil (.nav-field in jedem Punkt): Ohne Bewegung, bei neuer Fenstergröße oder neuen Bereichen sitzt es immer richtig.
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { timing } from '../lib/glide';
import { reducedMotion } from '../lib/starFlight';

export function useNavField(nav: RefObject<HTMLElement | null>, view: string) {
  const last = useRef<{ field: HTMLElement; glide?: Animation } | null>(null);
  useLayoutEffect(() => {
    const field = nav.current?.querySelector<HTMLElement>('.nav-btn.active > .nav-field');
    const old = last.current;
    if (field === old?.field) return;
    // vor dem Abbrechen messen: Wer mitten in der Fahrt weitertippt, lenkt das Feld um, statt dass es springt
    const from = old?.field.getBoundingClientRect();
    old?.glide?.cancel();
    last.current = field ? { field } : null;
    if (!field || !from?.height || reducedMotion()) return; // am iPhone gibt es kein Feld (Höhe 0)
    const way = from.top - field.getBoundingClientRect().top;
    last.current = { field, glide: field.animate([{ transform: `translateY(${way}px)` }, { transform: 'none' }], timing('--dur-slow')) };
  }, [nav, view]);
}
