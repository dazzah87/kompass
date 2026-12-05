// Wichtige Nummern (rein): Ärzte, Schule/Kita, Notfall – von Eltern gepflegt, für alle sichtbar (auch am Wand-iPad).
import { cleanText } from './text.ts';

export type ContactKind = 'emergency' | 'doctor' | 'school' | 'other';
export interface Contact { id: string; kind: ContactKind; name: string; phone: string; note: string; memberIds: string[] }

export const CONTACT_KINDS: ContactKind[] = ['emergency', 'doctor', 'school', 'other'];
export const CONTACT_LABEL: Record<ContactKind, string> = { emergency: 'Notfall', doctor: 'Ärzte', school: 'Schule & Kita', other: 'Weitere' };
export const CONTACT_ICON: Record<ContactKind, string> = { emergency: '🚑', doctor: '🩺', school: '🏫', other: '📇' };
export const MAX_CONTACTS = 60;

/** Bundesweite Nummern als Vorschlag (Deutschland). Eigene Ärzte/Schule tragen Eltern selbst ein. */
export const CONTACT_PRESETS: Omit<Contact, 'id'>[] = [
  { kind: 'emergency', name: 'Notruf (Feuerwehr, Rettungsdienst)', phone: '112', note: '', memberIds: [] },
  { kind: 'emergency', name: 'Polizei', phone: '110', note: '', memberIds: [] },
  { kind: 'doctor', name: 'Ärztlicher Bereitschaftsdienst', phone: '116 117', note: 'nachts, am Wochenende', memberIds: [] },
];

/** Telefonnummer: nur Ziffern, Leerzeichen, + / - ( ) – höchstens 30 Zeichen, mindestens 3 Ziffern */
export function cleanPhone(v: unknown): string | null {
  const s = cleanText(v, 30);
  if (!/^[+\d][\d\s/()-]*$/.test(s) || (s.match(/\d/g) ?? []).length < 3) return null;
  return s;
}

/** Für den Anruf-Link (tel:) – nur + und Ziffern */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** Eingabe prüfen; Fehlertext oder geprüfte Werte. knownMembers: nur bekannte Personen übernehmen. */
export function parseContact(v: Record<string, unknown>, knownMembers: string[], prev?: Contact): Omit<Contact, 'id'> | string {
  const name = v.name !== undefined ? cleanText(v.name, 80) : prev?.name ?? '';
  if (!name) return 'Bitte einen Namen eingeben';
  const phone = v.phone !== undefined ? cleanPhone(v.phone) : prev?.phone ?? null;
  if (!phone) return 'Bitte eine gültige Telefonnummer eingeben';
  const kind = v.kind !== undefined ? v.kind : prev?.kind ?? 'other';
  if (!CONTACT_KINDS.includes(kind as ContactKind)) return 'Art ungültig';
  const note = v.note !== undefined ? cleanText(v.note, 160) : prev?.note ?? '';
  const ids = Array.isArray(v.memberIds) ? v.memberIds : prev?.memberIds ?? [];
  const memberIds = [...new Set(ids.filter((x): x is string => typeof x === 'string' && knownMembers.includes(x)))];
  return { kind: kind as ContactKind, name, phone, note, memberIds };
}

/** Nach Art gruppiert, Notfall zuerst, innerhalb alphabetisch */
export function groupContacts(list: Contact[]): [ContactKind, Contact[]][] {
  return CONTACT_KINDS.map((k) => [k, list.filter((c) => c.kind === k).sort((a, b) => a.name.localeCompare(b.name, 'de'))] as [ContactKind, Contact[]])
    .filter(([, l]) => l.length > 0);
}
