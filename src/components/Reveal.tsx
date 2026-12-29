// Was erst nach einem Schalter oder Tipp erscheint, klappt weich auf und wieder zu (src/lib/glide.ts, foldBox).
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { foldBox } from '../lib/glide';

/** `open` = sichtbar; geschlossen steht nichts im Dokument. Beim ersten Zeichnen ohne Bewegung. */
export function Reveal({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const was = useRef(open);
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  useLayoutEffect(() => {
    if (was.current === open) return;
    was.current = open;
    if (box.current) foldBox(box.current, open, open ? undefined : () => setShown(false));
  }, [open]);
  if (!shown) return null;
  return (
    <div ref={box} id={id} className="reveal" inert={!open}>
      {children}
    </div>
  );
}
