// Cookidoo-Anmeldung in db.json verschlüsselt – gleicher Schlüssel wie Kalender-Konten und „Home“ (server/secretBox.ts).
import type { Db } from '../../schema.ts';
import { sealSecret, unsealSecret } from '../../secretBox.ts';

/** db.json-Text: Tokens nur verschlüsselt (das Objekt im Speicher bleibt unverändert) */
export const sealCookidoo = <T extends Pick<Db, 'cookidoo'>>(db: T, key: Buffer) => {
  const l = db.cookidoo.link;
  return { ...db, cookidoo: { ...db.cookidoo, link: l ? { ...l, secret: sealSecret(l.secret, key) } : null } };
};

/** Nach dem Laden: Tokens im Speicher wieder im Klartext */
export function unsealCookidoo(db: Pick<Db, 'cookidoo'>, key: Buffer) {
  const l = db.cookidoo.link;
  if (l) l.secret = unsealSecret(l.secret, key);
}
