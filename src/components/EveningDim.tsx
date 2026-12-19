// Abendmodus: ab der eingestellten Stunde liegt ein warmer, halbdunkler Schleier über allem (auch über Fenstern).
// Er fängt keine Berührungen ab. Eine Webseite kann die Beleuchtung des iPads nicht regeln – nur das Bild dämpfen.
import { useEffect } from 'react';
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
  const on = quietEnabled(prefs.quiet, me.role) && inEvening(now.getHours(), evening, quiet);
  // Grautext abends dunkler (theme.css [data-evening]), damit er unter dem Schleier lesbar bleibt
  useEffect(() => {
    const root = document.documentElement;
    if (on) root.dataset.evening = '';
    else delete root.dataset.evening;
    return () => {
      delete root.dataset.evening;
    };
  }, [on]);
  if (!on) return null;
  return overlay(<div className="evening-dim" aria-hidden="true" data-testid="evening" />);
}
