// Kalender-Links (iCal-Geheimlinks: wer sie hat, liest den Kalender ohne Anmeldung) in db.json verschlüsselt –
// gleicher Schlüssel wie Konten, Plex und Cookidoo (server/secretBox.ts). Im Speicher stehen sie im Klartext.
import type { Db } from './schema.ts';
import { seal, unseal } from './secretBox.ts';

const SEALED = /^v1:/;
type Box = { url?: string };

/** db.json-Text: Links nur verschlüsselt. Ein nicht lesbarer Link (fremder Schlüssel) bleibt als verschlüsselter Text. */
export const sealCalendars = <T extends Pick<Db, 'calendars'>>(db: T, key: Buffer): T => ({
  ...db,
  calendars: db.calendars.map((c) => (SEALED.test(c.url) ? c : { ...c, url: seal({ url: c.url } as never, key) })),
});

/** Nach dem Laden: Links wieder im Klartext. Klartext von früher bleibt (wird beim nächsten Speichern verschlüsselt);
 *  passt der Schlüssel nicht, bleibt der verschlüsselte Text stehen – der Link meldet sich dann als ungültig, statt
 *  beim nächsten Speichern endgültig verloren zu gehen. */
export function unsealCalendars(db: Pick<Db, 'calendars'>, key: Buffer) {
  for (const c of db.calendars) {
    if (typeof c.url !== 'string' || !SEALED.test(c.url)) continue;
    const url = (unseal(c.url, key, `Kalender-Link „${c.name}“ nicht lesbar`, 'Link in den Einstellungen neu eintragen') as Box).url;
    if (typeof url === 'string') c.url = url;
  }
}
