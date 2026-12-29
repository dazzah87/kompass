// Umschalter und Reiter: Die Markierung wandert zum gewählten Knopf (src/lib/glide.ts, src/styles/motion.css).
import { useLayoutEffect, useRef, type HTMLAttributes } from 'react';
import { slideMark } from '../lib/glide';

/** Hülle um die Knöpfe (direkte Kinder); gewählt = Klasse `on` oder aria-selected */
export function SlideMark({ as: Tag = 'div', className = '', ...rest }: HTMLAttributes<HTMLElement> & { as?: 'div' | 'nav' }) {
  const box = useRef<HTMLElement>(null);
  const last = useRef<HTMLElement | null>(null);
  // nach jedem Zeichnen: Welcher Knopf gewählt ist, wissen nur die Kinder
  useLayoutEffect(() => {
    const on = box.current?.querySelector<HTMLElement>(":scope > :is(.on, [aria-selected='true'])") ?? null;
    const prev = last.current;
    last.current = on;
    if (on && prev && prev !== on && prev.isConnected) slideMark(prev, on);
  });
  return (
    <Tag
      ref={(el: HTMLElement | null) => {
        box.current = el;
      }}
      className={`slide-mark ${className}`.trim()}
      {...rest}
    />
  );
}
