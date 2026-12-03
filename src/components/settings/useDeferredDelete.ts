import { useState } from 'react';
import { useApp } from '../../ctx';

/** Loeschen mit "Rueckgaengig": sofort ausblenden, erst nach 6 s wirklich loeschen. */
export function useDeferredDelete(text: string, run: () => Promise<unknown>): [boolean, () => void] {
  const { toast } = useApp();
  const [hidden, setHidden] = useState(false);
  const trigger = () => {
    setHidden(true);
    const t = window.setTimeout(() => void run(), 6000);
    toast({ text, undo: () => { clearTimeout(t); setHidden(false); } });
  };
  return [hidden, trigger];
}
