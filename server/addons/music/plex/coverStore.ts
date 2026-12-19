// Cover auf der Platte des Kompass-Rechners (DATA_DIR/plex-covers): einmal bei Plex verkleinert, danach von hier – auch nach
// einem Neustart und für alle Geräte. Der Schlüssel enthält Plex' Änderungszeit des Bildes (c<id>-<zeit>), ein neues Cover
// bekommt also einen neuen Schlüssel. Höchstens MAX_FILES Dateien; Trennen oder Verbinden mit einem anderen Server leert den Ordner (resetPlex).
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR } from '../../../store.ts';

export interface CoverImage {
  data: Buffer;
  type: string;
}
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_FILES = 1500;
const PRUNE_EVERY = 100;
let writes = 0;

const dir = () => join(DATA_DIR, 'plex-covers');
/** Nur Schlüssel mit Änderungszeit (c<id>-<zeit>) – ohne sie könnte ein altes Cover ewig bleiben */
export const isStableKey = (key: string) => key.length <= 40 && /^c\d+-\d+$/.test(key);

export function readCover(key: string): CoverImage | null {
  if (!isStableKey(key)) return null;
  for (const [type, ext] of Object.entries(EXT)) {
    const f = join(dir(), `${key}.${ext}`);
    if (!existsSync(f)) continue;
    try {
      const data = readFileSync(f);
      return data.length ? { data, type } : null;
    } catch {
      return null;
    } // gerade beim Aufräumen gelöscht ⇒ neu holen
  }
  return null;
}

/** Speichern ist nur ein Zwischenspeicher: klappt es nicht (Platte voll), läuft alles weiter über Plex.
 *  Erst in eine Hilfsdatei, dann umbenennen: ein Absturz mitten im Schreiben hinterlässt nie ein halbes Bild,
 *  das Geräte sonst ein Jahr lang behielten (Cache-Control immutable). */
export function writeCover(key: string, img: CoverImage): void {
  const ext = EXT[img.type];
  if (!ext || !isStableKey(key)) return;
  try {
    mkdirSync(dir(), { recursive: true });
    const file = join(dir(), `${key}.${ext}`);
    writeFileSync(`${file}.tmp`, img.data);
    renameSync(`${file}.tmp`, file);
    if (++writes % PRUNE_EVERY === 0) prune();
  } catch (e) {
    console.warn('[plex] Cover nicht gespeichert:', (e as Error).message);
  }
}

/** Zu viele Dateien ⇒ die ältesten löschen, bis 90 % frei sind */
export function prune(max = MAX_FILES): void {
  const files = readdirSync(dir()).map((name) => ({ name, at: statSync(join(dir(), name)).mtimeMs }));
  if (files.length <= max) return;
  files.sort((a, b) => a.at - b.at);
  for (const f of files.slice(0, files.length - Math.floor(max * 0.9))) rmSync(join(dir(), f.name), { force: true });
}

export function clearCovers(): void {
  rmSync(dir(), { recursive: true, force: true });
}
