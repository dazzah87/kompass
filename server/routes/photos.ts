// API: Profilfotos der Personen (Typ per Magic Bytes geprueft, max. 2 MB).
import { mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { Hono, type Context } from 'hono';
import { IMAGE_MIME, MAX_PHOTO_BYTES, imageType, type ImageType } from '../../shared/image.ts';
import type { Env } from '../auth.ts';
import { DATA_DIR, getDb, save, uid } from '../store.ts';
import { writeAtomic } from '../writeAtomic.ts';
import { bad, manage, notFound } from './util.ts';

/** Ablage: data/photos/<personId>.<jpg|png|webp> */
export const photoDir = () => join(DATA_DIR, 'photos');
const dir = photoDir;
const filesOf = (id: string) => {
  try {
    return readdirSync(dir()).filter((f) => f.startsWith(`${id}.`));
  } catch {
    return []; // Ordner gibt es noch nicht
  }
};
/** Datei zu einem Namen ohne Endung (Personenfoto `<personId>`, Familienfoto `album-<id>`) */
export const fileOf = (id: string): { path: string; type: ImageType } | null => {
  const [name] = filesOf(id);
  return name ? { path: join(dir(), name), type: name.split('.').pop() as ImageType } : null;
};
/** Rohdaten einer Anfrage lesen und prüfen: Größe (vor und nach dem Lesen) und echtes Bildformat */
export async function readImage(c: Context<Env>): Promise<{ buf: Uint8Array; type: ImageType } | string> {
  if (Number(c.req.header('content-length') ?? 0) > MAX_PHOTO_BYTES) return 'Foto ist zu groß (max. 2 MB)';
  const buf = new Uint8Array(await c.req.arrayBuffer());
  if (buf.length > MAX_PHOTO_BYTES) return 'Foto ist zu groß (max. 2 MB)';
  const type = imageType(buf);
  return type ? { buf, type } : 'Bitte ein JPEG-, PNG- oder WebP-Bild wählen';
}
/** Beim Loeschen einer Person mit aufrufen. `keep`: diese Datei bleibt (das gerade gespeicherte neue Foto) */
export function removePhoto(id: string, keep?: string) {
  for (const f of filesOf(id)) if (f !== keep) rmSync(join(dir(), f), { force: true });
}

export const photoRoutes = new Hono<Env>()
  .get('/members/:id/photo', (c) => {
    // nur echte Personen – sonst wären über diesen Weg auch Familienfotos (album-…) erreichbar
    const m = getDb().members.find((x) => x.id === c.req.param('id'));
    const f = m ? fileOf(m.id) : null;
    if (!f) return notFound(c);
    // URL enthaelt ?v=<version>, daher darf der Browser lange zwischenspeichern
    return c.body(readFileSync(f.path), 200, {
      'Content-Type': IMAGE_MIME[f.type],
      'Cache-Control': 'private, max-age=31536000, immutable',
    });
  })
  .put('/members/:id/photo', manage, async (c) => {
    const m = getDb().members.find((x) => x.id === c.req.param('id'));
    if (!m) return notFound(c);
    const img = await readImage(c);
    if (typeof img === 'string') return bad(c, img);
    const { buf, type } = img;
    mkdirSync(dir(), { recursive: true, mode: 0o700 });
    // Erst das neue sicher ablegen, dann das alte entfernen: scheitert das Schreiben (Platte voll), bleibt das bisherige.
    // Zwischendatei mit anderem Anfang, sonst fände fileOf sie als Foto dieser Person
    const name = `${m.id}.${type}`;
    writeAtomic(join(dir(), name), buf, join(dir(), `neu-${name}.tmp`));
    removePhoto(m.id, name);
    m.photo = uid();
    save('members');
    return c.json(m);
  })
  .delete('/members/:id/photo', manage, (c) => {
    const m = getDb().members.find((x) => x.id === c.req.param('id'));
    if (!m) return notFound(c);
    removePhoto(m.id);
    m.photo = null;
    save('members');
    return c.json(m);
  });
