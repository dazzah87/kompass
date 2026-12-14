// Symbole der Wichtigen Nummern (rein): gezeichnete Strich-Symbole statt Emojis, automatisch aus Name und Kategorie.
// Die Oberfläche ordnet jedem Schlüssel ein lucide-Symbol zu (src/components/contacts/Glyph.tsx). Ein früher gewähltes
// Emoji (`icon`) bleibt gespeichert, wird aber nicht mehr gezeigt – sechs gleiche Emojis untereinander wirkten unruhig.
import type { Contact, ContactKind } from './contacts.ts';

export const GLYPHS = [
  'siren',
  'shield',
  'flame',
  'ambulance',
  'flask',
  'pill',
  'stethoscope',
  'heart',
  'smile',
  'eye',
  'hospital',
  'paw',
  'school',
  'baby',
  'trophy',
  'music',
  'landmark',
  'house',
  'key',
  'wrench',
  'contact',
] as const;
export type Glyph = (typeof GLYPHS)[number];

/** Symbol der Kategorie (Überschrift, Reiter, Formular) */
export const KIND_GLYPH: Record<ContactKind, Glyph> = {
  emergency: 'siren',
  doctor: 'stethoscope',
  school: 'school',
  office: 'landmark',
  other: 'contact',
};

/** Aus dem Namen (erste Regel gewinnt: „Feuerwehr & Notarzt“ ⇒ Flamme, nicht Krankenwagen) */
const BY_NAME: [RegExp, Glyph][] = [
  [/polizei/i, 'shield'],
  [/feuerwehr|brand/i, 'flame'],
  [/gift/i, 'flask'],
  [/apothek/i, 'pill'],
  [/rettung|notarzt|krankenwagen|notruf|bereitschaft/i, 'ambulance'],
  [/zahn/i, 'smile'],
  [/augen/i, 'eye'],
  [/tierarzt|tierärzt|tierklinik/i, 'paw'],
  [/klinik|krankenhaus/i, 'hospital'],
  [/kinderarzt|kinderärzt|hebamme/i, 'heart'],
  [/kita|kinderg|krippe|tagesmutter/i, 'baby'],
  [/musik|klavier|gitarre|chor/i, 'music'],
  [/verein|trainer|sport|fußball|fussball|schwimm|tennis/i, 'trophy'],
  [/ämter|amt\b|rathaus|behörde|bürgerbüro|bürgerservice/i, 'landmark'],
  [/schlüssel/i, 'key'],
  [/hausverwalt|vermiet|hausmeister/i, 'house'],
  [/handwerk|klempner|elektrik|heizung/i, 'wrench'],
];

/** Notfall-Kacheln zeigen Emojis (Wunsch: auf einen Blick erkennbar); sonst bleibt es bei Strich-Symbolen */
const EMERGENCY_EMOJI: [RegExp, string][] = [
  [/polizei/i, '🚓'],
  [/feuerwehr|brand/i, '🚒'],
  [/apothek/i, '💊'],
  [/gift/i, '🧪'],
  [/rettung|notarzt|krankenwagen|bereitschaft|notdienst/i, '🚑'],
];
export const emergencyEmoji = (name: string) => EMERGENCY_EMOJI.find(([re]) => re.test(name))?.[1] ?? '🚨';

/** Symbol eines Eintrags: aus dem Namen, sonst das der Kategorie */
export function contactGlyph(c: Pick<Contact, 'name' | 'kind'>): Glyph {
  return BY_NAME.find(([re]) => re.test(c.name))?.[1] ?? KIND_GLYPH[c.kind];
}
