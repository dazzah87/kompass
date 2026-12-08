// Abendmodus: ab der eingestellten Stunde liegt ein warmer, halbdunkler Schleier über allem (auch über Fenstern).
// Er fängt keine Berührungen ab. Eine Webseite kann die Beleuchtung des iPads nicht regeln – nur das Bild dämpfen.
import { DEFAULT_SETTINGS } from '../../shared/settings';
import { useApp } from '../ctx';
import { hourStep, useNow } from '../hooks';
import { inEvening, quietEnabled } from '../lib/quiet';
import { overlay } from './ui';

export function EveningDim() {
  const { settings, prefs, me } = useApp();
  const now = useNow(60_000, hourStep);
  // gemerkter Stand von vor dem Update (offline) kennt den Abendmodus noch nicht
  const { evening = DEFAULT_SETTINGS.display.evening, quiet } = settings.display;
  if (!quietEnabled(prefs.quiet, me.role) || !inEvening(now.getHours(), evening, quiet)) return null;
  return overlay(<div className="evening-dim" aria-hidden="true" data-testid="evening" />);
}
