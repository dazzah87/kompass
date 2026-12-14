// Scrollende Spalte der Aufgaben-Tafel; den Hinweis aufs Weiterscrollen setzt src/lib/scrollHintWatch.ts (Klasse `scroll`).
import type { ReactNode } from 'react';

export function FadeScroll({ children }: { children: ReactNode }) {
  return <div className="scroll">{children}</div>;
}
