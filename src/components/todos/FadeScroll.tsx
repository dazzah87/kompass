// Scrollende Spalte, die unten ausblendet, solange darunter noch Aufgaben verborgen sind.
import type { ReactNode } from 'react';
import { useScrollFade } from '../../hooks';

export function FadeScroll({ children }: { children: ReactNode }) {
  const ref = useScrollFade<HTMLDivElement>();
  return <div ref={ref} className="scroll">{children}</div>;
}
