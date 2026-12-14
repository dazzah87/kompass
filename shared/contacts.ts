// Wichtige Nummern (rein): Notfall, Gesundheit, Schule/Kita, Verein, Ämter … – von Eltern gepflegt, für alle sichtbar (auch am Wand-iPad).
import { cleanText } from './text.ts';
import { hasHours, parseWeek, weekdays, type Week } from './contactHours.ts';

/** Feste Kategorien (Reihenfolge = Anzeige); 'doctor' heißt aus Rücksicht auf gespeicherte Daten weiter so */
export type ContactKind = 'emergency' | 'doctor' | 'school' | 'club' | 'office' | 'home' | 'other';
export interface Contact {
  id: string; kind: ContactKind; name: string; phone: string; note: string; memberIds: string[];
  /** Weitere Hinweise zu den Zeiten, freier Text (mehrzeilig; früher die einzigen Sprechzeiten) */
  hours: string;
  /** Sprechzeiten je Wochentag (shared/contactHours.ts), leer = keine */
  openHours: Week;
  /** Telefonsprechstunde je Wochentag, leer = keine */
  phoneHours: Week;
  /** Ausführlicher Name für die Details (z. B. mit Ärzten), '' = wie `name` (kurz, für die Liste) */
  fullName: string;
  /** Webseite (nur http/https), '' = keine */
  website: string;
  /** Adresse (mehrzeilig) */
  address: string;
  /** Symbol aus CONTACT_ICONS; '' = automatisch (aus Name und Art) */
  icon: string;
}

export const CONTACT_KINDS: ContactKind[] = ['emergency', 'doctor', 'school', 'club', 'office', 'home', 'other'];
export const CONTACT_LABEL: Record<ContactKind, string> = {
  emergency: 'Notfall', doctor: 'Gesundheit', school: 'Schule & Kita', club: 'Verein & Freizeit', office: 'Ämter & Behörden', home: 'Haus & Handwerk', other: 'Weitere',
};
export const CONTACT_ICON: Record<ContactKind, string> = { emergency: '🚨', doctor: '🩺', school: '🏫', club: '⚽', office: '🏛️', home: '🔧', other: '📇' };
/** Wählbare Symbole (Reihenfolge = Anzeige im Formular) */
export const CONTACT_ICONS = ['🚒', '🚓', '🚑', '🚨', '☠️', '🩺', '🦷', '👁️', '💊', '🏥', '🏫', '🧸', '⚽', '🎵', '🏛️', '🔧', '🐾', '🏠', '📇'] as const;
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
  [/musik|klavier|gitarre|chor/i, '🎵'],
  [/verein|trainer|sport|fußball|fussball|schwimm|tennis/i, '⚽'],
  [/ämter|amt\b|rathaus|behörde|bürgerbüro|bürgerservice/i, '🏛️'],
  [/handwerk|klempner|elektrik|heizung|schlüsseldienst|hausmeister|hausverwalt/i, '🔧'],
];
export function contactIcon(c: Pick<Contact, 'icon' | 'name' | 'kind'>): string {
  if (c.icon) return c.icon;
  return AUTO.find(([re]) => re.test(c.name))?.[1] ?? CONTACT_ICON[c.kind];
}

/** Bundesweite Nummern als Vorschlag (Deutschland). Eigene Ärzte/Schule tragen Eltern selbst ein. */
const preset = (kind: ContactKind, name: string, phone: string, note = '', website = ''): Omit<Contact, 'id'> => ({ kind, name, phone, note, memberIds: [], hours: '', address: '', icon: '', openHours: [], phoneHours: [], website, fullName: '' });
export const CONTACT_PRESETS: Omit<Contact, 'id'>[] = [
  preset('emergency', 'Polizei', '110'),
  preset('emergency', 'Feuerwehr & Notarzt', '112'),
  preset('doctor', 'Ärztlicher Bereitschaftsdienst', '116 117', 'nachts, am Wochenende'),
  // Offizielle Notdienst-Auskunft der Apotheken (Festnetz kostenlos); welche Apotheke gerade offen hat, zeigt die
  // Suche auf aponet.de – die Daten selbst gibt es nur gegen Lizenz, darum bewusst kein eigener Abruf.
  preset('emergency', 'Apotheken-Notdienst', '0800 00 22833', 'Vom Handy ohne Vorwahl: 22833 (max. 69 ct/Min.)', 'https://www.aponet.de/notdienstsuche'),
];

/** Telefonnummer: nur Ziffern, Leerzeichen, + / - ( ) – höchstens 30 Zeichen, mindestens 3 Ziffern */
export function cleanPhone(v: unknown): string | null {
  const s = cleanText(v, 30);
  if (!/^[+\d][\d\s/()-]*$/.test(s) || (s.match(/\d/g) ?? []).length < 3) return null;
  return s;
}

/** Webseite: nur http(s), ohne Zugangsdaten; „praxis.de“ ⇒ „https://praxis.de“. Leer ⇒ ''. Ungültig ⇒ null */
export function cleanWebsite(v: unknown): string | null {
  const s = cleanText(v, 200);
  if (!s) return '';
  // „praxis.de:8080“ hat keinen Anfang wie „https:“ (Doppelpunkt vor Ziffern = Port)
  const withScheme = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password || !u.hostname.includes('.') || /\s/.test(s)) return null;
    return u.href;
  } catch { return null; }
}
/** Webseite ohne „https://“ und Schrägstrich am Ende anzeigen */
export const websiteLabel = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

const digits = (s: string) => s.replace(/\D/g, '');
/** Die 5 W-Fragen für den Notruf (112 Feuerwehr & Notarzt, 110 Polizei) – rechts in den Details, auch für Kinder lesbar.
 *  Klassische Merkhilfe der Feuerwehren und Polizei; die Leitstelle führt ohnehin durchs Gespräch. */
export const EMERGENCY_GUIDE: Record<'112' | '110', [string, string][]> = {
  112: [
    ['Wo ist es passiert?', 'Ort, Straße, Hausnummer, Stockwerk'],
    ['Was ist passiert?', 'Feuer, Unfall, plötzlich krank …'],
    ['Wie viele sind betroffen?', 'Verletzte oder Kranke'],
    ['Welche Verletzungen oder Beschwerden?', 'z. B. blutet, atmet schwer, ist bewusstlos'],
    ['Warten auf Rückfragen!', 'Nicht selbst auflegen'],
  ],
  110: [
    ['Wo ist es passiert?', 'Ort, Straße, Hausnummer'],
    ['Was ist passiert?', 'Einbruch, Unfall, Streit, Diebstahl …'],
    ['Wann ist es passiert?', 'gerade eben oder vor einer Weile'],
    ['Wer ist beteiligt?', 'Personen, Fahrzeuge, Fluchtrichtung'],
    ['Warten auf Rückfragen!', 'Nicht selbst auflegen'],
  ],
};
export const emergencyGuide = (c: Pick<Contact, 'phone'>) => {
  const d = digits(c.phone);
  return d === '112' || d === '110' ? EMERGENCY_GUIDE[d] : null;
};

/** Name in den Details: der ausführliche, sonst der kurze aus der Liste */
export const detailName = (c: Pick<Contact, 'name' | 'fullName'>) => c.fullName || c.name;

/** Hat der Eintrag mehr als Name und Nummer? (dann Details rechts bzw. im Fenster) */
export const hasDetails = (c: Contact) => !!(emergencyGuide(c) || c.hours || c.address || c.note || c.website || hasHours(weekdays(c.openHours)) || hasHours(weekdays(c.phoneHours)));

/** Eingabe prüfen; Fehlertext oder geprüfte Werte */
export function parseContact(v: Record<string, unknown>, prev?: Contact): Omit<Contact, 'id'> | string {
  const pick = <T>(k: string, clean: (x: unknown) => T, fallback: T): T => (v[k] !== undefined ? clean(v[k]) : fallback);
  const name = pick('name', (x) => cleanText(x, 80), prev?.name ?? '');
  if (!name) return 'Bitte einen Namen eingeben';
  const phone = pick('phone', cleanPhone, prev?.phone ?? null);
  if (!phone) return 'Bitte eine gültige Telefonnummer eingeben';
  const kind = v.kind !== undefined ? v.kind : prev?.kind ?? 'other';
  if (!CONTACT_KINDS.includes(kind as ContactKind)) return 'Art ungültig';
  const icon = v.icon !== undefined ? v.icon : prev?.icon ?? '';
  if (icon !== '' && !(CONTACT_ICONS as readonly unknown[]).includes(icon)) return 'Symbol ungültig';
  const website = pick('website', cleanWebsite, prev?.website ?? '');
  if (website === null) return 'Bitte eine gültige Webseite eingeben (z. B. praxis-muster.de)';
  const openHours = v.openHours !== undefined ? parseWeek(v.openHours, 'Sprechzeiten') : prev?.openHours ?? [];
  if (typeof openHours === 'string') return openHours;
  const phoneHours = v.phoneHours !== undefined ? parseWeek(v.phoneHours, 'Telefonsprechstunde') : prev?.phoneHours ?? [];
  if (typeof phoneHours === 'string') return phoneHours;
  return {
    kind: kind as ContactKind, name, phone,
    note: pick('note', (x) => cleanText(x, 160), prev?.note ?? ''),
    memberIds: [], // „Für wen?“ gibt es nicht mehr (alle gehen zu denselben Ärzten) – beim Speichern leeren statt unsichtbar behalten
    hours: pick('hours', (x) => cleanText(x, 300, true), prev?.hours ?? ''),
    address: pick('address', (x) => cleanText(x, 160, true), prev?.address ?? ''),
    icon: icon as string,
    openHours, phoneHours, website,
    fullName: pick('fullName', (x) => cleanText(x, 120), prev?.fullName ?? ''),
  };
}

/** Notfall nach Nummer (kurze zuerst: 110, 112, 116 117, dann längere), sonst alphabetisch */
const order = (k: ContactKind) => (a: Contact, b: Contact) => {
  if (k !== 'emergency') return a.name.localeCompare(b.name, 'de');
  const [x, y] = [digits(a.phone), digits(b.phone)];
  return x.length - y.length || x.localeCompare(y) || a.name.localeCompare(b.name, 'de');
};
/** Nach Art gruppiert, Notfall zuerst */
export function groupContacts(list: Contact[]): [ContactKind, Contact[]][] {
  return CONTACT_KINDS.map((k) => [k, list.filter((c) => c.kind === k).sort(order(k))] as [ContactKind, Contact[]])
    .filter(([, l]) => l.length > 0);
}
