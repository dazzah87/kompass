// Inhalt einer Sicherung am zweiten Ort: db.json UND die Personenfotos (data/photos/) in einer Datei.
// Ältere Sicherungen enthalten nur db.json – unpack erkennt beides.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const KIND = 'kompass-sicherung';
/** Nur Dateinamen, wie routes/photos.ts sie anlegt (<personId>.<jpg|png|webp>) – schützt beim Zurückspielen vor Pfaden wie ../ */
export const PHOTO_NAME = /^[A-Za-z0-9_-]{1,64}\.(jpg|png|webp)$/;

/** `key`: Schlüssel der Zugangsdaten in db.json (server/secretBox.ts) – fehlt in älteren Sicherungen */
export interface Bundle {
  db: string;
  photos: Record<string, string>;
  key?: string;
}

/** db.json + Fotos (Base64) + Schlüssel der Zugangsdaten als ein Text – in Stücken: je Foto wird erst beim Weiterlesen
 *  gelesen, so liegt beim Sichern nie alles auf einmal im Speicher (bis zu 40 Familienfotos à 2 MB + Personenfotos) */
export function* packParts(dbText: string, photosDir: string, key: string | null = null): Generator<Buffer> {
  const str = (v: string) => Buffer.from(JSON.stringify(v));
  yield Buffer.from(`{"kind":${JSON.stringify(KIND)},"version":1,"db":`);
  yield str(dbText);
  yield Buffer.from(',"photos":{');
  const names = existsSync(photosDir)
    ? readdirSync(photosDir)
        .filter((n) => PHOTO_NAME.test(n))
        .sort()
    : [];
  for (const [i, f] of names.entries()) {
    yield Buffer.from(`${i ? ',' : ''}${JSON.stringify(f)}:`);
    yield str(readFileSync(join(photosDir, f)).toString('base64'));
  }
  yield Buffer.from(key ? `},"key":${JSON.stringify(key)}}` : '}}');
}

/** Dasselbe als ein Text (Tests, kleine Daten) */
export const pack = (dbText: string, photosDir: string, key: string | null = null): string =>
  Buffer.concat([...packParts(dbText, photosDir, key)]).toString();

/** Text aus einer Sicherung → db.json-Text + Fotos (alte Sicherungen: nur db.json, keine Fotos) */
export function unpack(text: string): Bundle {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { db: text, photos: {} };
  }
  const b = data as { kind?: unknown; db?: unknown; photos?: unknown; key?: unknown } | null;
  if (b?.kind !== KIND) return { db: text, photos: {} };
  if (typeof b.db !== 'string') throw new Error('Die Sicherung ist keine gültige Kompass-Datei');
  const photos: Record<string, string> = {};
  for (const [name, b64] of Object.entries((b.photos ?? {}) as Record<string, unknown>)) {
    if (PHOTO_NAME.test(name) && typeof b64 === 'string') photos[name] = b64;
  }
  return { db: b.db, photos, ...(typeof b.key === 'string' ? { key: b.key } : {}) };
}

/** Fotos aus einer Sicherung nach data/photos/ schreiben (nur für den Besitzer lesbar). Gibt die Anzahl zurück. */
export function writePhotos(photos: Record<string, string>, photosDir: string): number {
  const list = Object.entries(photos).filter(([n]) => PHOTO_NAME.test(n));
  if (!list.length) return 0;
  mkdirSync(photosDir, { recursive: true, mode: 0o700 });
  for (const [n, b64] of list) writeFileSync(join(photosDir, n), Buffer.from(b64, 'base64'), { mode: 0o600 });
  return list.length;
}
