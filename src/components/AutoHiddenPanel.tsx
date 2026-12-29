// Leiste „… wurde ausgeblendet“ (geprüft in AutoHiddenBar.tsx): „Wieder einschalten“ schaltet die Bereiche sofort an
// (volle vier Wochen Frist, server/featureUse.ts), „×“ blendet den Hinweis auf diesem Gerät aus.
import { useState } from 'react';
import { EyeOff, X } from 'lucide-react';
import type { AutoFeature } from '../../shared/featureUse';
import { useApp } from '../ctx';
import { useSaveSettings } from '../hooks';
import { dismiss, hiddenKey, hiddenText } from '../lib/hiddenAreas';

const store = () => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};

export function AutoHiddenPanel({ keys }: { keys: AutoFeature[] }) {
  const { settings } = useApp();
  const save = useSaveSettings();
  const [closed, setClosed] = useState('');
  const seen = keys.map((k) => hiddenKey(k, settings.autoHidden[k] ?? ''));
  if (closed === seen.join()) return null;
  const close = () => {
    dismiss(store(), seen, settings.autoHidden);
    setClosed(seen.join());
  };
  return (
    <div className="offline-bar u-stripe-l hidden-bar" role="status" data-testid="auto-hidden">
      <EyeOff size={20} aria-hidden />
      <span className="hidden-bar-text">{hiddenText(keys)}</span>
      <button
        className="btn sm"
        disabled={save.isPending}
        onClick={() => save.mutate({ features: Object.fromEntries(keys.map((k) => [k, true])) }, { onSuccess: close })}
      >
        Wieder einschalten
      </button>
      <button className="btn ghost icon" aria-label="Hinweis ausblenden" onClick={close}>
        <X size={20} />
      </button>
    </div>
  );
}
