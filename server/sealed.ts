// Alles, was in db.json nur verschlüsselt stehen darf – an einer Stelle. Ein neuer geheimer Bereich wird HIER eingetragen
// (Laden und Speichern nutzen nur diese Liste); server/sealed.test.ts prüft, dass kein Geheimnis im Klartext auf die Platte geht.
import { sealCalendars, unsealCalendars } from './calendarSeal.ts';
import { sealCookidoo, unsealCookidoo } from './addons/cookidoo/seal.ts';
import { sealPlex, unsealPlex } from './addons/music/plex/seal.ts';
import type { Db } from './schema.ts';
import { sealAccounts, unsealAccounts } from './secretBox.ts';

interface Part {
  /** Text für db.json: dieser Bereich verschlüsselt (das Objekt im Speicher bleibt unverändert) */
  seal: (db: Db, key: Buffer) => Db;
  /** nach dem Laden: dieser Bereich im Speicher wieder im Klartext */
  unseal: (db: Db, key: Buffer) => void;
}

/** Kalender-Konten, Kalender-Links, Cookidoo, Plex */
const PARTS: Part[] = [
  { seal: (db, key) => sealAccounts(db, key) as unknown as Db, unseal: unsealAccounts },
  { seal: (db, key) => sealCalendars(db, key), unseal: unsealCalendars },
  { seal: (db, key) => sealCookidoo(db, key) as Db, unseal: unsealCookidoo },
  { seal: (db, key) => sealPlex(db, key) as Db, unseal: unsealPlex },
];

/** db.json-Text: alle Geheimnisse verschlüsselt */
export const sealDb = (db: Db, key: Buffer): Db => PARTS.reduce((d, p) => p.seal(d, key), db);

/** Nach dem Laden: alle Geheimnisse im Speicher im Klartext */
export function unsealDb(db: Db, key: Buffer): void {
  for (const p of PARTS) p.unseal(db, key);
}
