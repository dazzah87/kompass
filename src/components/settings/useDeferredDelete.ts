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

/** Wie oben, fuer Listen: mehrere Eintraege, jeder mit eigenem „Rueckgaengig“. */
export function useDeferredDeletes(run: (id: string) => Promise<unknown>): [(id: string) => boolean, (id: string, text: string) => void] {
  const { toast } = useApp();
  const [hidden, setHidden] = useState<string[]>([]);
  const trigger = (id: string, text: string) => {
    setHidden((h) => [...h, id]);
    const t = window.setTimeout(() => void run(id), 6000);
    toast({ text, undo: () => { clearTimeout(t); setHidden((h) => h.filter((x) => x !== id)); } });
  };
  return [(id) => hidden.includes(id), trigger];
}
