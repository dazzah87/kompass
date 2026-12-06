// Wand-iPad: zeigt die PIN-Abfrage, wann immer eine geschützte Aktion sie braucht (siehe src/lib/pinGate.ts).
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { onUnlockExtended, setPinAsker, setUnlockedUntil } from '../lib/pinGate';
import { PinDialog } from './PinDialog';

export function PinHost() {
  const qc = useQueryClient();
  const [resolve, setResolve] = useState<((ok: boolean) => void) | null>(null);
  useEffect(() => {
    setPinAsker(() => new Promise<boolean>((r) => setResolve(() => r)));
    // Eltern-Modus beim Benutzen verlängert ⇒ Anzeige der Restzeit nachziehen
    onUnlockExtended((until) => qc.setQueryData(['pin'], (d: { set: boolean } | undefined) => ({ set: d?.set ?? true, until })));
    return () => { setPinAsker(null); onUnlockExtended(null); };
  }, [qc]);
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
