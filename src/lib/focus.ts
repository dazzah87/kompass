// Sprung von der Startseite an eine bestimmte Stelle eines Bereichs (eine Liste, die Spalte einer Person):
// Der Bereich lädt evtl. erst nach – so lange wird kurz nachgesehen, dann dorthin gerollt und die Stelle kurz markiert.
import { reducedMotion } from './starFlight';

type Spot = Pick<HTMLElement, 'scrollIntoView' | 'classList'>;
type Find = (key: string) => Spot | null;

const byAttr: Find = (key) => document.querySelector<HTMLElement>(`[data-focus="${key}"]`);

// bis zu 6 s: der Bereich wird beim ersten Mal erst geladen (übers Netz zu Hause auch mal langsamer)
export function focusWhenReady(key: string, find: Find = byAttr, tries = 120) {
  const el = find(key);
  if (el) {
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
    el.classList.add('focus-flash');
    setTimeout(() => el.classList.remove('focus-flash'), 1600);
    return;
  }
  if (tries > 0) setTimeout(() => focusWhenReady(key, find, tries - 1), 50);
}
