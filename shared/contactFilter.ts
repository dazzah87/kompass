// Lokales bei vielen Einträgen (rein): Kategorie-Reiter mit Anzahl (Notfall als „Im Notfall“ hinten), Schnellfilter „Jetzt offen“, Suche über Name, Notiz, Nummer.
import { groupContacts, type Contact, type ContactKind } from './contacts.ts';
import { openStatus } from './contactHours.ts';
import { fold } from './text.ts';

export type ContactCat = ContactKind | 'all';
/** Kurz für die Reiter (alle in eine Zeile am iPad); die Überschrift in der Liste bleibt CONTACT_LABEL */
export const CONTACT_SHORT: Record<ContactKind, string> = {
  emergency: 'Im Notfall',
  doctor: 'Gesundheit',
  school: 'Schule & Kita',
  office: 'Ämter',
  other: 'Weitere',
};
/** Suche erst ab so vielen Einträgen außerhalb von Notfall (darunter reicht ein Blick) */
export const SEARCH_FROM = 8;

const digits = (s: string) => s.replace(/\D/g, '');

/** Passt der Eintrag zur Suche? Jedes Wort muss irgendwo vorkommen (Name, ausführlicher Name, Notiz, Adresse, Nummer ohne Leerzeichen). */
export function matchContact(c: Contact, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold([c.name, c.fullName, c.note, c.address].join(' '));
  const num = digits(c.phone);
  return words.every((w) => hay.includes(w) || (/^\d+$/.test(w) && num.includes(w)));
}

/** Reihenfolge der Reiter und Abschnitte: Notfall steht als „Im Notfall“ hinten (Zugabe), „Weitere“ danach nur, wenn belegt */
export const TAB_ORDER: ContactKind[] = ['doctor', 'school', 'office', 'emergency', 'other'];

export interface ContactPage {
  /** Reiter mit Anzahl (zu Schnellfilter und Suche) in TAB_ORDER, auch leere (zeigt, was es gibt; dort eintragen geht über „Neu“) – „Weitere“ nur, wenn belegt */
  cats: [ContactKind, number][];
  /** Gilt der gewählte Reiter noch? Sonst „Alle“ */
  cat: ContactCat;
  /** Sichtbare Gruppen nach Reiter, Suche und Schnellfilter */
  groups: [ContactKind, Contact[]][];
  /** Suche anbieten? */
  search: boolean;
  /** Alle Einträge zu Schnellfilter und Suche (Zahl an „Alle“) */
  total: number;
  /** Jetzt offen (nach Sprechzeiten, ohne Notrufe) im gewählten Reiter und zur Suche – Zahl am Schnellfilter, gezählt wie auf der Startseite */
  openNow: number;
}

/** Hat der Eintrag laut Sprechzeiten gerade offen? (ohne Zeiten: nein) */
export const isOpenNow = (c: Contact, now: Date) => openStatus(c.openHours, now)?.kind === 'open';

/** Hat gerade offen und ist kein Notruf: Die sind immer erreichbar und sagen über Öffnungszeiten nichts. Zählt in Lokales und auf Start gleich. */
export const countsAsOpen = (c: Contact, now: Date) => c.kind !== 'emergency' && isOpenNow(c, now);

/** `onlyOpen`: Schnellfilter „Jetzt offen“ – nur Einträge, die zum Zeitpunkt `now` offen haben; Notrufe bleiben (immer erreichbar) */
export function contactPage(list: Contact[], cat: ContactCat, query: string, now = new Date(), onlyOpen = false): ContactPage {
  const all = groupContacts(list);
  const of = (k: ContactKind) => all.find(([x]) => x === k)?.[1] ?? [];
  const search = list.filter((c) => c.kind !== 'emergency').length >= SEARCH_FROM;
  const q = search ? query : '';
  const open = (c: Contact) => c.kind === 'emergency' || isOpenNow(c, now);
  const keep = (c: Contact) => matchContact(c, q) && (!onlyOpen || open(c));
  // Zahlen an den Reitern wie die Liste: mit Schnellfilter und Suche (sonst „Gesundheit 3“ am Reiter, darunter nur 2)
  const cats = TAB_ORDER.filter((k) => k !== 'other' || of(k).length > 0).map(
    (k) => [k, of(k).filter(keep).length] as [ContactKind, number],
  );
  const valid: ContactCat = cat === 'all' || cats.some(([k]) => k === cat) ? cat : 'all';
  const shown = TAB_ORDER.filter((k) => valid === 'all' || k === valid);
  const groups = shown.map((k) => [k, of(k).filter(keep)] as [ContactKind, Contact[]]).filter(([, l]) => l.length > 0);
  // im gewählten Reiter, mit Suche; Notrufe bleiben in der Liste stehen, zählen aber nicht als „offen“
  const openNow = shown.reduce((n, k) => n + of(k).filter((c) => matchContact(c, q) && countsAsOpen(c, now)).length, 0);
  return { cats, cat: valid, groups, search, total: list.filter(keep).length, openNow };
}
