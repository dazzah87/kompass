// Wand-iPad: zeigt die PIN-Abfrage, wann immer eine geschützte Aktion sie braucht (siehe src/lib/pinGate.ts).
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { familyApi } from '../apiFamily';
import { getUnlockedUntil, noteLeft, onUnlockExtended, setPinAsker, setUnlockedUntil } from '../lib/pinGate';
import { isParentWork, keepAliveDue } from '../lib/parentKeepAlive';
import { PinDialog } from './PinDialog';

export function PinHost() {
  const qc = useQueryClient();
  const [resolve, setResolve] = useState<((ok: boolean) => void) | null>(null);
  useEffect(() => {
    setPinAsker(() => new Promise<boolean>((r) => setResolve(() => r)));
    // Eltern-Modus beim Benutzen verlängert ⇒ Anzeige der Restzeit nachziehen
    onUnlockExtended((until) => qc.setQueryData(['pin'], (d: { set: boolean } | undefined) => ({ set: d?.set ?? true, until })));
    return () => {
      setPinAsker(null);
      onUnlockExtended(null);
    };
  }, [qc]);
  useParentKeepAlive();
  if (!resolve) return null;
  const done = (until: number | null) => {
    if (until) {
      setUnlockedUntil(until);
      qc.setQueryData(['pin'], (d: { set: boolean } | undefined) => ({ set: d?.set ?? true, until }));
    }
    resolve(until !== null);
    setResolve(null);
  };
  return <PinDialog onDone={done} />;
}

/** Eltern tippen in einem Formular ⇒ Eltern-Modus beim Server verlängern (gedrosselt), nicht erst beim Speichern */
function useParentKeepAlive() {
  useEffect(() => {
    let last = 0;
    const on = (kind: 'key' | 'pointer') => (e: Event) => {
      const now = Date.now();
      if (!keepAliveDue(now, last, getUnlockedUntil()) || !isParentWork(kind, e.target instanceof Element ? e.target : null)) return;
      last = now;
      familyApi
        .extend()
        .then((r) => noteLeft(r.left))
        .catch(() => {
          last = 0;
        }); // offline ⇒ beim nächsten Tippen neu
    };
    const key = on('key'),
      pointer = on('pointer');
    document.addEventListener('keydown', key, true);
    document.addEventListener('input', key, true);
    document.addEventListener('pointerdown', pointer, true);
    return () => {
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('input', key, true);
      document.removeEventListener('pointerdown', pointer, true);
    };
  }, []);
}
