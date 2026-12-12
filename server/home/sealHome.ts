// Zugangsdaten im Bereich „Home“ (Sonos, Home Connect) in db.json verschlüsselt – gleicher Schlüssel wie die
// Kalender-Konten (server/secretBox.ts): eine kopierte db.json allein verrät sie nicht. Ohne Zugriff auf den Speicher (kein Kreis).
import type { Db, HomeLink } from '../schema.ts';
import { sealSecret, unsealSecret } from '../secretBox.ts';

type Sealed = Omit<HomeLink, 'secret'> & { secret: string };
const sealOne = (l: HomeLink | null, key: Buffer): Sealed | null => (l ? { ...l, secret: sealSecret(l.secret, key) } : null);

/** db.json-Text: Zugangsdaten nur verschlüsselt (das Objekt im Speicher bleibt unverändert) */
export const sealHome = <T extends Pick<Db, 'home'>>(db: T, key: Buffer) =>
  ({ ...db, home: { sonos: sealOne(db.home.sonos, key), homeConnect: sealOne(db.home.homeConnect, key) } });

/** Nach dem Laden: Zugangsdaten im Speicher wieder im Klartext */
export function unsealHome(db: Pick<Db, 'home'>, key: Buffer) {
  for (const k of ['sonos', 'homeConnect'] as const) {
    const l = db.home[k];
    if (l) l.secret = unsealSecret(l.secret, key);
  }
}
