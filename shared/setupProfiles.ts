// Ersteinrichtung: „Wofür nutzt ihr Kompass?“ – ein Profil schaltet passende Bereiche an, der Rest bleibt aus.
// Später jederzeit änderbar (Einstellungen → Funktionen). Wetter bleibt immer aus (keine Anfrage nach draußen ohne Zutun).
import type { Settings } from './settings-types.ts';

export const SETUP_PROFILES = ['calendar', 'toddler', 'school'] as const;
export type SetupProfile = (typeof SETUP_PROFILES)[number];

export const PROFILE_INFO: Record<SetupProfile, { title: string; hint: string }> = {
  calendar: { title: 'Nur Kalender', hint: 'Nur der Familienkalender – alles andere lässt sich später einschalten.' },
  toddler: { title: 'Kleinkind', hint: 'Kalender, Aufgaben, Listen mit Einkauf und wichtige Nummern (Kita, Ärzte).' },
  school: { title: 'Schulkind', hint: 'Dazu Stundenplan und Urlaubsansicht mit Schulferien.' },
};

type Features = Settings['features'];
const OFF: Omit<Features, 'weather'> = {
  calendar: true, // Kalender ist bei jedem Profil an
  vacation: false,
  shopping: false,
  contacts: false,
  school: false,
  chores: false,
  lists: false,
  home: false,
};

/** Bereiche eines Profils (ohne Wetter – das bleibt, wie es ist) */
export function profileFeatures(p: SetupProfile): Omit<Features, 'weather'> {
  if (p === 'calendar') return { ...OFF };
  const family = { ...OFF, chores: true, lists: true, shopping: true, contacts: true };
  return p === 'toddler' ? family : { ...family, school: true, vacation: true };
}
