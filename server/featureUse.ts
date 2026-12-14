// Ungenutztes ausblenden (Regeln: shared/featureUse.ts): merkt sich, wann ein Bereich zuletzt benutzt wurde, und
// schaltet ab, was vier Wochen niemand geöffnet hat. Läuft mit der minütlichen Prüfung (server/push/service.ts).
import { AUTO_FEATURES, unusedFeatures, type AutoFeature, type FeatureUsage } from '../shared/featureUse.ts';
import { today } from './config.ts';
import { kidIds } from './people.ts';
import { getDb, save, saveLater } from './store.ts';

/** Bereich benutzt (Ansicht geöffnet, Eintrag geändert) – höchstens ein Schreibvorgang je Tag und Bereich */
export function markUsed(feature: AutoFeature, now = Date.now()) {
  const db = getDb();
  const day = today(now);
  if (db.featureUse[feature] === day) return;
  db.featureUse[feature] = day;
  saveLater();
}

/** Stundenplan erscheint auch in „Mein Tag“ und bei den Aufgaben – solange ein Kind einen hat, ist er in Gebrauch */
function inUse(): Set<AutoFeature> {
  const kids = kidIds();
  const db = getDb();
  return new Set(db.timetables.some((t) => kids.has(t.memberId) && Object.keys(t.cells).length) ? ['school'] : []);
}

/** Schaltet ab, was vier Wochen niemand benutzt hat, und vermerkt es (Einstellungen zeigen den Grund). Gibt die Bereiche zurück. */
export function hideUnused(now = Date.now()): AutoFeature[] {
  const db = getDb();
  const day = today(now);
  // Ohne Eintrag (neue Einrichtung, frisch eingeschaltet) beginnt die Frist heute
  for (const k of AUTO_FEATURES)
    if (db.settings.features[k] && !db.featureUse[k]) {
      db.featureUse[k] = day;
      saveLater();
    }
  // Listen aus: die Einkaufsliste kann niemand öffnen – Frist anhalten, sonst wäre sie beim Wiedereinschalten still weg
  if (!db.settings.features.lists && db.settings.features.shopping && db.featureUse.shopping !== day) {
    db.featureUse.shopping = day;
    saveLater();
  }
  const hide = unusedFeatures(db.settings.features, db.featureUse, day, inUse());
  if (!hide.length) return hide;
  for (const k of hide) {
    db.settings.features[k] = false;
    db.settings.autoHidden[k] = day;
  }
  save('settings');
  return hide;
}

/** Nach dem Speichern der Einstellungen: frisch eingeschaltete Bereiche bekommen wieder volle vier Wochen */
export function noteSwitchedOn(before: Record<AutoFeature, boolean>, now = Date.now()) {
  const db = getDb();
  for (const k of AUTO_FEATURES) if (!before[k] && db.settings.features[k]) db.featureUse[k] = today(now);
}

/** Für Einstellungen → Zustand: je Bereich an/aus, zuletzt benutzt, ausgeblendet am, in Gebrauch */
export function usageList(): FeatureUsage[] {
  const db = getDb();
  const busy = inUse();
  return AUTO_FEATURES.map((feature) => ({
    feature,
    on: db.settings.features[feature],
    lastUsed: db.featureUse[feature] ?? null,
    hiddenOn: db.settings.autoHidden[feature] ?? null,
    inUse: busy.has(feature),
  }));
}
