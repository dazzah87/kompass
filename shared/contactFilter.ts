// Wichtige Nummern bei vielen Einträgen (rein): Notfall getrennt, Kategorie-Reiter mit Anzahl, Suche über Name, Notiz, Nummer.
import { CONTACT_KINDS, groupContacts, type Contact, type ContactKind } from './contacts.ts';
import { openStatus } from './contactHours.ts';

export type ContactCat = ContactKind | 'all';
/** Kurz für die Reiter (alle in eine Zeile am iPad); die Überschrift in der Liste bleibt CONTACT_LABEL */
export const CONTACT_SHORT: Record<ContactKind, string> = {
  emergency: 'Notfall',
  doctor: 'Gesundheit',
  school: 'Schule & Kita',
  office: 'Ämter',
  other: 'Weitere',
};
/** Suche erst ab so vielen Einträgen außerhalb von Notfall (darunter reicht ein Blick) */
export const SEARCH_FROM = 8;

/** Klein, ohne Akzente/Umlaut-Punkte: „Bürgeramt“ findet man auch mit „burger“ */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const digits = (s: string) => s.replace(/\D/g, '');

/** Passt der Eintrag zur Suche? Jedes Wort muss irgendwo vorkommen (Name, ausführlicher Name, Notiz, Adresse, Nummer ohne Leerzeichen). */
export function matchContact(c: Contact, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold([c.name, c.fullName, c.note, c.address].join(' '));
  const num = digits(c.phone);
  return words.every((w) => hay.includes(w) || (/^\d+$/.test(w) && num.includes(w)));
}

export interface ContactPage {
  /** Notfall: immer sichtbar, unabhängig von Reiter und Suche */
  sos: Contact[];
  /** Reiter: alle Kategorien außer Notfall mit Anzahl, auch leere (zeigt, was es gibt; dort eintragen geht über „Neu“) */
  cats: [ContactKind, number][];
  /** Gilt der gewählte Reiter noch? Sonst „Alle“ */
  cat: ContactCat;
  /** Sichtbare Gruppen nach Reiter und Suche */
  groups: [ContactKind, Contact[]][];
  /** Suche anbieten? */
  search: boolean;
  /** Einträge außerhalb von Notfall */
  total: number;
  /** Jetzt offen (nach Sprechzeiten), außerhalb von Notfall – Zahl am Schnellfilter */
  openNow: number;
}

/** Hat der Eintrag laut Sprechzeiten gerade offen? (ohne Zeiten: nein – Bereitschaft und Notruf stehen unter „Alle“) */
export const isOpenNow = (c: Contact, now: Date) => openStatus(c.openHours, now)?.kind === 'open';

/** `onlyOpen`: Schnellfilter „Jetzt offen“ – nur Einträge, die zum Zeitpunkt `now` offen haben (Notfall bleibt immer) */
export function contactPage(list: Contact[], cat: ContactCat, query: string, now = new Date(), onlyOpen = false): ContactPage {
  const all = groupContacts(list);
  const sos = all.find(([k]) => k === 'emergency')?.[1] ?? [];
  const rest = all.filter(([k]) => k !== 'emergency');
  const total = rest.reduce((n, [, l]) => n + l.length, 0);
  const cats = CONTACT_KINDS.filter((k) => k !== 'emergency').map(
    (k) => [k, rest.find(([x]) => x === k)?.[1].length ?? 0] as [ContactKind, number],
  );
  const valid: ContactCat = cat === 'emergency' ? 'all' : cat;
  const search = total >= SEARCH_FROM;
  const q = search ? query : '';
  const groups = rest
    .filter(([k]) => valid === 'all' || k === valid)
    .map(([k, l]) => [k, l.filter((c) => matchContact(c, q) && (!onlyOpen || isOpenNow(c, now)))] as [ContactKind, Contact[]])
    .filter(([, l]) => l.length > 0);
  const openNow = rest.reduce((n, [, l]) => n + l.filter((c) => isOpenNow(c, now)).length, 0);
  return { sos, cats, cat: valid, groups, search, total, openNow };
}
