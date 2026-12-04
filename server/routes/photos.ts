// API: Profilfotos der Personen (Typ per Magic Bytes geprueft, max. 2 MB).
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Hono } from 'hono';
import { IMAGE_MIME, MAX_PHOTO_BYTES, imageType, type ImageType } from '../../shared/image.ts';
import type { Env } from '../auth.ts';
import { DATA_DIR, getDb, save, uid } from '../store.ts';
import { bad, manage, notFound } from './util.ts';

/** Profilfotos: data/photos/<personId>.<jpg|png|webp>. Nur echte Bilder (Magic Bytes), max. 2 MB. */

const dir = () => join(DATA_DIR, 'photos');
const fileOf = (id: string): { path: string; type: ImageType } | null => {
  const name = (() => { try { return readdirSync(dir()).find((f) => f.startsWith(`${id}.`)); } catch { return undefined; } })();
  return name ? { path: join(dir(), name), type: name.split('.').pop() as ImageType } : null;
};
/** Beim Loeschen einer Person mit aufrufen */
export function removePhoto(id: string) {
  const f = fileOf(id);
  if (f) rmSync(f.path, { force: true });
}

export const photoRoutes = new Hono<Env>()
  .get('/members/:id/photo', (c) => {
    const f = fileOf(c.req.param('id'));
    if (!f) return notFound(c);
    // URL enthaelt ?v=<version>, daher darf der Browser lange zwischenspeichern
    return c.body(readFileSync(f.path), 200, { 'Content-Type': IMAGE_MIME[f.type], 'Cache-Control': 'private, max-age=31536000, immutable' });
  })
  .put('/members/:id/photo', manage, async (c) => {
    const m = getDb().members.find((x) => x.id === c.req.param('id'));
    if (!m) return notFound(c);
    if (Number(c.req.header('content-length') ?? 0) > MAX_PHOTO_BYTES) return bad(c, 'Foto ist zu groß (max. 2 MB)');
    const buf = new Uint8Array(await c.req.arrayBuffer());
    if (buf.length > MAX_PHOTO_BYTES) return bad(c, 'Foto ist zu groß (max. 2 MB)');
    const type = imageType(buf);
    if (!type) return bad(c, 'Bitte ein JPEG-, PNG- oder WebP-Bild wählen');
    mkdirSync(dir(), { recursive: true, mode: 0o700 });
    removePhoto(m.id);
    writeFileSync(join(dir(), `${m.id}.${type}`), buf, { mode: 0o600 });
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
