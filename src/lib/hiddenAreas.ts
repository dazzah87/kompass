// Hinweis, wenn Kompass einen Bereich von selbst ausgeblendet hat (vier Wochen ungenutzt, shared/featureUse.ts):
// Eltern sehen ihn einmal oben, mit „Wieder einschalten“. Rein bis auf den Gerätespeicher fürs Wegtippen.
import { AUTO_FEATURES, type AutoFeature, type FeatureUse } from '../../shared/featureUse';
import type { Settings } from '../../shared/settings-types';

/** So lange nach dem Ausblenden steht der Hinweis – danach erklären es nur noch die Einstellungen */
export const HINT_DAYS = 14;

export const AREA_TITLE: Record<AutoFeature, string> = {
  shopping: 'Einkaufsliste',
  school: 'Stundenplan',
  contacts: 'Wichtige Nummern',
  vacation: 'Urlaubsansicht',
};

/** Schlüssel zum Wegtippen: wird derselbe Bereich später erneut ausgeblendet, ist das ein neuer Hinweis */
export const hiddenKey = (k: AutoFeature, day: string) => `${k}|${day}`;

const DAY_MS = 86_400_000;
const age = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS);

/** Bereiche, die Kompass vor höchstens HINT_DAYS Tagen ausgeblendet hat, noch aus sind und hier nicht weggetippt wurden */
export function freshlyHidden(
  features: Settings['features'],
  hidden: FeatureUse,
  today: string,
  dismissed: ReadonlySet<string>,
): AutoFeature[] {
  return AUTO_FEATURES.filter((k) => {
    const day = hidden[k];
    if (!day || features[k] || dismissed.has(hiddenKey(k, day))) return false;
    const n = age(day, today);
    return n >= 0 && n <= HINT_DAYS;
  });
}

/** „Stundenplan wurde ausgeblendet“ · zwei: „Stundenplan und Urlaubsansicht wurden …“ */
export function hiddenText(keys: readonly AutoFeature[]): string {
  const names = keys.map((k) => AREA_TITLE[k]);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names.at(-1)}` : names[0];
  return `${list} ${names.length > 1 ? 'wurden' : 'wurde'} ausgeblendet – vier Wochen lang nicht benutzt`;
}

export const DISMISSED_KEY = 'pk.autoHiddenSeen';

export function loadDismissed(storage: Pick<Storage, 'getItem'> | null): Set<string> {
  try {
    const all: unknown = JSON.parse(storage?.getItem(DISMISSED_KEY) ?? '[]');
    return new Set(Array.isArray(all) ? all.filter((v): v is string => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
}

/** Merkt die Hinweise als gesehen; behält nur, was noch aktuell ist (die Liste wächst nicht ohne Ende) */
export function dismiss(storage: Pick<Storage, 'getItem' | 'setItem'> | null, keys: readonly string[], current: FeatureUse): void {
  const live = new Set(AUTO_FEATURES.flatMap((k) => (current[k] ? [hiddenKey(k, current[k])] : [])));
  const next = [...new Set([...loadDismissed(storage), ...keys])].filter((k) => live.has(k));
  try {
    storage?.setItem(DISMISSED_KEY, JSON.stringify(next));
  } catch {
    /* privat/voll: dann nur bis zum Neuladen weg */
  }
}
