// Ungenutztes ausblenden: Bereiche, die vier Wochen niemand öffnet, schaltet Kompass von selbst ab (Einstellungen →
// Allgemein → Funktionen, dort wieder einschaltbar). Rein, ohne Seiteneffekte – Server: server/featureUse.ts.
import type { Settings } from './settings-types.ts';

/** Bereiche, die sich selbst ausblenden. Wetter nicht: es steht nur in der Kopfzeile und wird nie „geöffnet“. */
export const AUTO_FEATURES = ['shopping', 'school', 'contacts', 'vacation'] as const;
export type AutoFeature = (typeof AUTO_FEATURES)[number];

/** Zuletzt benutzt je Bereich (Tag YYYY-MM-DD) */
export type FeatureUse = Partial<Record<AutoFeature, string>>;

/** Nach so vielen Tagen ohne Benutzung wird ausgeblendet */
export const UNUSED_DAYS = 28;

export const isAutoFeature = (v: unknown): v is AutoFeature => AUTO_FEATURES.includes(v as AutoFeature);

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS);

/**
 * Eingeschaltete Bereiche, die seit UNUSED_DAYS Tagen niemand benutzt hat. Ohne Eintrag in `use` gilt ein Bereich als
 * gerade erst benutzt (der Server trägt beim ersten Start „heute“ ein) – so verschwindet nach dem Update nichts sofort.
 * `inUse`: Bereiche, die gerade anderweitig in Gebrauch sind (z. B. ein Stundenplan, der in „Mein Tag“ erscheint).
 */
export function unusedFeatures(
  features: Settings['features'],
  use: FeatureUse,
  today: string,
  inUse: ReadonlySet<AutoFeature> = new Set(),
): AutoFeature[] {
  return AUTO_FEATURES.filter((k) => {
    const last = use[k];
    return features[k] && !inUse.has(k) && !!last && daysBetween(last, today) >= UNUSED_DAYS;
  });
}

/** Tage bis zum Ausblenden (0 = ist fällig) – für die Anzeige im Zustand */
export const daysUntilHidden = (last: string, today: string) => Math.max(0, UNUSED_DAYS - daysBetween(last, today));

/** Nutzung eines Bereichs für Einstellungen → Zustand (GET /admin/status) */
export type FeatureUsage = {
  feature: AutoFeature;
  on: boolean;
  /** zuletzt benutzt (Tag) – null: noch kein Eintrag */
  lastUsed: string | null;
  /** von Kompass ausgeblendet am (Tag) */
  hiddenOn: string | null;
  /** gerade anderweitig in Gebrauch – wird nicht ausgeblendet */
  inUse: boolean;
};

/** Bereich, der zu einer Ansicht gehört (Öffnen = Benutzen); Kalender, Aufgaben, Listen gehören zu keinem */
export function featureOfView(view: string): AutoFeature | null {
  return view === 'school' ? 'school' : view === 'contacts' ? 'contacts' : view === 'vacation' ? 'vacation' : null;
}
