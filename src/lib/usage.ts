// Bereich geöffnet ⇒ dem Server melden (zählt als benutzt; vier Wochen ohne ⇒ ausgeblendet, shared/featureUse.ts).
// Je Gerät, Bereich und Tag höchstens einmal – das Wand-iPad wechselt oft die Ansicht.
import { featureOfView, type AutoFeature } from '../../shared/featureUse';

const KEY = 'pk.usage';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Bereich, der heute von diesem Gerät noch nicht gemeldet wurde (und ab jetzt als gemeldet gilt), sonst null */
export function usageToReport(view: string, day: string, store: Store): AutoFeature | null {
  const feature = featureOfView(view);
  if (!feature) return null;
  let seen: Record<string, string> = {};
  try {
    seen = JSON.parse(store.getItem(KEY) ?? '{}') ?? {};
  } catch {
    /* kaputt ⇒ neu anfangen */
  }
  if (seen[feature] === day) return null;
  try {
    store.setItem(KEY, JSON.stringify({ ...seen, [feature]: day }));
  } catch {
    /* Speicher voll/privat: dann eben öfter melden */
  }
  return feature;
}
