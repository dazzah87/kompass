// Hinweis oben für Eltern, wenn Kompass einen Bereich von selbst ausgeblendet hat (Regeln: src/lib/hiddenAreas.ts).
// Hier nur die Prüfung (klein, im Startpaket); die Leiste selbst lädt erst, wenn es etwas zu zeigen gibt.
import { dayKey } from '../lib/fmt';
import { useApp } from '../ctx';
import { freshlyHidden, loadDismissed } from '../lib/hiddenAreas';
import { AutoHiddenPanel } from './lazy';

const store = () => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};

export function AutoHiddenBar() {
  const { settings, canManage } = useApp();
  if (!canManage) return null;
  const keys = freshlyHidden(settings.features, settings.autoHidden, dayKey(new Date()), loadDismissed(store()));
  return keys.length ? <AutoHiddenPanel keys={keys} /> : null;
}
