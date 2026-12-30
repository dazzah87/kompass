// API: Familienfotos für den Ruhemodus (shared/album.ts). Ablage neben den Personenfotos – data/photos/album-<id>.<typ> –,
// damit Sicherungen (server/bundle.ts) sie ohne Weiteres mitnehmen. Die Liste steht in settings.display.photos.ids.
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { Hono } from 'hono';
import { ALBUM_ID, MAX_ALBUM } from '../../shared/album.ts';
import { IMAGE_MIME } from '../../shared/image.ts';
import type { Env } from '../auth.ts';
import { getDb, save, uid } from '../store.ts';
import { writeAtomic } from '../writeAtomic.ts';
import { fileOf, photoDir, readImage } from './photos.ts';
import { bad, manage, notFound } from './util.ts';

const name = (id: string) => `album-${id}`;
const album = () => getDb().settings.display.photos;

export const albumRoutes = new Hono<Env>()
  .get('/album/:id', (c) => {
    const id = c.req.param('id');
    const f = ALBUM_ID.test(id) && album().ids.includes(id) ? fileOf(name(id)) : null;
    if (!f) return notFound(c);
    // jede Kennung gehört zu genau einem Bild ⇒ darf lange zwischengespeichert werden
    return c.body(readFileSync(f.path), 200, {
      'Content-Type': IMAGE_MIME[f.type],
      'Cache-Control': 'private, max-age=31536000, immutable',
    });
  })
  .post('/album', manage, async (c) => {
    if (album().ids.length >= MAX_ALBUM) return bad(c, `Höchstens ${MAX_ALBUM} Fotos – bitte erst eins entfernen`);
    const img = await readImage(c);
    if (typeof img === 'string') return bad(c, img);
    // nach dem Lesen noch einmal: mehrere gleichzeitige Uploads kämen sonst alle an der ersten Prüfung vorbei
    if (album().ids.length >= MAX_ALBUM) return bad(c, `Höchstens ${MAX_ALBUM} Fotos – bitte erst eins entfernen`);
    const id = uid();
    mkdirSync(photoDir(), { recursive: true, mode: 0o700 });
    // Zwischendatei mit anderem Anfang wie bei den Personenfotos, sonst fände fileOf sie
    const file = `${name(id)}.${img.type}`;
    writeAtomic(join(photoDir(), file), img.buf, join(photoDir(), `neu-${file}.tmp`));
    album().ids.push(id);
    save('settings');
    return c.json(getDb().settings);
  })
  .delete('/album/:id', manage, (c) => {
    const id = c.req.param('id');
    const p = album();
    if (!ALBUM_ID.test(id) || !p.ids.includes(id)) return notFound(c);
    const f = fileOf(name(id));
    if (f) rmSync(f.path, { force: true });
    p.ids = p.ids.filter((x) => x !== id);
    save('settings');
    return c.json(getDb().settings);
  });
