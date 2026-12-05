// Wichtige Nummern (rein): Ärzte, Schule/Kita, Notfall – von Eltern gepflegt, für alle sichtbar (auch am Wand-iPad).
import { cleanText } from './text.ts';

export type ContactKind = 'emergency' | 'doctor' | 'school' | 'other';
export interface Contact {
  id: string; kind: ContactKind; name: string; phone: string; note: string; memberIds: string[];
  /** Sprechzeiten/Öffnungszeiten, freier Text (mehrzeilig) */
  hours: string;
  /** Adresse (mehrzeilig) */
  address: string;
  /** Symbol aus CONTACT_ICONS; '' = automatisch (aus Name und Art) */
  icon: string;
}

export const CONTACT_KINDS: ContactKind[] = ['emergency', 'doctor', 'school', 'other'];
export const CONTACT_LABEL: Record<ContactKind, string> = { emergency: 'Notfall', doctor: 'Ärzte', school: 'Schule & Kita', other: 'Weitere' };
export const CONTACT_ICON: Record<ContactKind, string> = { emergency: '🚨', doctor: '🩺', school: '🏫', other: '📇' };
/** Wählbare Symbole (Reihenfolge = Anzeige im Formular) */
export const CONTACT_ICONS = ['🚒', '🚓', '🚑', '🚨', '☠️', '🩺', '🦷', '👁️', '💊', '🏥', '🏫', '🧸', '🐾', '🏠', '📇'] as const;
export const MAX_CONTACTS = 60;

/** Automatisches Symbol aus dem Namen (Polizei ≠ Feuerwehr ≠ Rettungsdienst), sonst nach Art */
const AUTO: [RegExp, string][] = [
  [/polizei/i, '🚓'],
  [/feuerwehr|brand/i, '🚒'],
  [/gift/i, '☠️'],
  [/rettung|notarzt|krankenwagen|notruf/i, '🚑'],
  [/zahn/i, '🦷'],
  [/augen/i, '👁️'],
  [/apothek/i, '💊'],
  [/klinik|krankenhaus/i, '🏥'],
  [/tierarzt|tierärzt|tierklinik/i, '🐾'],
  [/kita|kinderg|krippe|tagesmutter/i, '🧸'],
];
export function contactIcon(c: Pick<Contact, 'icon' | 'name' | 'kind'>): string {
  if (c.icon) return c.icon;
  return AUTO.find(([re]) => re.test(c.name))?.[1] ?? CONTACT_ICON[c.kind];
}

/** Bundesweite Nummern als Vorschlag (Deutschland). Eigene Ärzte/Schule tragen Eltern selbst ein. */
const preset = (kind: ContactKind, name: string, phone: string, note = ''): Omit<Contact, 'id'> => ({ kind, name, phone, note, memberIds: [], hours: '', address: '', icon: '' });
export const CONTACT_PRESETS: Omit<Contact, 'id'>[] = [
  preset('emergency', 'Feuerwehr & Rettungsdienst', '112'),
  preset('emergency', 'Polizei', '110'),
  preset('doctor', 'Ärztlicher Bereitschaftsdienst', '116 117', 'nachts, am Wochenende'),
];

/** Telefonnummer: nur Ziffern, Leerzeichen, + / - ( ) – höchstens 30 Zeichen, mindestens 3 Ziffern */
export function cleanPhone(v: unknown): string | null {
  const s = cleanText(v, 30);
  if (!/^[+\d][\d\s/()-]*$/.test(s) || (s.match(/\d/g) ?? []).length < 3) return null;
  return s;
}

/** Eingabe prüfen; Fehlertext oder geprüfte Werte. knownMembers: nur bekannte Personen übernehmen. */
export function parseContact(v: Record<string, unknown>, knownMembers: string[], prev?: Contact): Omit<Contact, 'id'> | string {
  const pick = <T>(k: string, clean: (x: unknown) => T, fallback: T): T => (v[k] !== undefined ? clean(v[k]) : fallback);
  const name = pick('name', (x) => cleanText(x, 80), prev?.name ?? '');
  if (!name) return 'Bitte einen Namen eingeben';
  const phone = pick('phone', cleanPhone, prev?.phone ?? null);
  if (!phone) return 'Bitte eine gültige Telefonnummer eingeben';
  const kind = v.kind !== undefined ? v.kind : prev?.kind ?? 'other';
  if (!CONTACT_KINDS.includes(kind as ContactKind)) return 'Art ungültig';
  const icon = v.icon !== undefined ? v.icon : prev?.icon ?? '';
  if (icon !== '' && !(CONTACT_ICONS as readonly unknown[]).includes(icon)) return 'Symbol ungültig';
  const ids = Array.isArray(v.memberIds) ? v.memberIds : prev?.memberIds ?? [];
  return {
    kind: kind as ContactKind, name, phone,
    note: pick('note', (x) => cleanText(x, 160), prev?.note ?? ''),
    memberIds: [...new Set(ids.filter((x): x is string => typeof x === 'string' && knownMembers.includes(x)))],
    hours: pick('hours', (x) => cleanText(x, 300, true), prev?.hours ?? ''),
    address: pick('address', (x) => cleanText(x, 160, true), prev?.address ?? ''),
    icon: icon as string,
  };
}

/** Nach Art gruppiert, Notfall zuerst, innerhalb alphabetisch */
export function groupContacts(list: Contact[]): [ContactKind, Contact[]][] {
  return CONTACT_KINDS.map((k) => [k, list.filter((c) => c.kind === k).sort((a, b) => a.name.localeCompare(b.name, 'de'))] as [ContactKind, Contact[]])
    .filter(([, l]) => l.length > 0);
}
