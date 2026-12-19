// Wand-iPad oben rechts: „🔒 Eltern“ entsperrt mit der Eltern-PIN; entsperrt läuft die Zeit sichtbar ab, „Sperren“ beendet sofort.
import { useQueryClient } from '@tanstack/react-query';
import { Lock, LockOpen } from 'lucide-react';
import { familyApi } from '../../apiFamily';
import { useNow, useParentMode } from '../../hooks';
import { askPin, setUnlockedUntil } from '../../lib/pinGate';

export function ParentChip() {
  const { until, unlocked } = useParentMode(true);
  if (!unlocked || !until) {
    return (
      <button className="parent-chip press" onClick={() => void askPin()} aria-label="Eltern-Modus (PIN)" title="Eltern-Modus">
        <Lock size={20} />
        <span className="hide-compact">Eltern</span>
      </button>
    );
  }
  return <Unlocked until={until} />;
}

/** Entsperrt: Restzeit sekundengenau. Nur hier tickt es jede Sekunde – gesperrt schlaeft der Knopf (spart Akku). */
function Unlocked({ until }: { until: number }) {
  const qc = useQueryClient();
  const now = useNow(1000);
  const left = Math.max(0, Math.round((until - now.getTime()) / 1000));
  const lock = async () => {
    await familyApi.lock().catch(() => undefined);
    setUnlockedUntil(null);
    qc.setQueryData(['pin'], (d: { set: boolean } | undefined) => ({ set: d?.set ?? true, until: null }));
  };
  return (
    <button className="parent-chip on press" onClick={() => void lock()} aria-label="Eltern-Modus beenden (sperren)" title="Sperren">
      <LockOpen size={20} /> {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
      <span className="hide-compact"> · Sperren</span>
    </button>
  );
}
