// Plex-Zugangsschlüssel in db.json verschlüsselt – gleicher Schlüssel wie Kalender-Konten und Cookidoo (server/secretBox.ts).
import type { Db } from '../../../schema.ts';
import { sealSecret, unsealSecret } from '../../../secretBox.ts';

/** db.json-Text: Schlüssel nur verschlüsselt (das Objekt im Speicher bleibt unverändert) */
export const sealPlex = <T extends Pick<Db, 'plex'>>(db: T, key: Buffer) => ({
  ...db,
  plex: db.plex ? { ...db.plex, secret: sealSecret(db.plex.secret, key) } : null,
});

/** Nach dem Laden: Schlüssel im Speicher wieder im Klartext (nicht lesbar ⇒ leer, die Karte meldet „neu verbinden“) */
export function unsealPlex(db: Pick<Db, 'plex'>, key: Buffer) {
  if (db.plex) db.plex.secret = unsealSecret(db.plex.secret, key);
}
