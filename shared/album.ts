// Familienfotos im Ruhemodus (rein, ohne DOM/Node): welche Fotos gelten, wann laufen sie, welches ist gerade dran.
/** Höchstens so viele Fotos – hält Sicherungen klein (jedes Foto ~0,3–0,5 MB nach dem Verkleinern in der App) */
export const MAX_ALBUM = 40;
/** Längste Seite beim Hochladen (App verkleinert vorher): scharf am iPad, klein genug für die 2-MB-Grenze */
export const ALBUM_EDGE = 1600;
/** Jedes Foto so lange, dann sanft das nächste */
export const SLIDE_MS = 60_000;
/** Dateiname ohne Endung: data/photos/album-<id>.<typ> – nur, was der Server selbst vergibt */
export const ALBUM_ID = /^[a-z0-9]{6,32}$/;

/** Gespeicherte Liste säubern: nur gültige, keine doppelten, höchstens MAX_ALBUM */
export function cleanAlbumIds(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === 'string' && ALBUM_ID.test(x)))].slice(0, MAX_ALBUM);
}

/** Fotos laufen nur in der ersten Stunde der Ruhezeit (danach Uhr und dunkel – spart Akku und Licht im Raum) */
export const photoHour = (hour: number, quiet: { from: number; to: number }) => quiet.from !== quiet.to && hour === quiet.from;

/** Welches Foto gerade dran ist: jede Nacht an anderer Stelle beginnen (`day` = fortlaufender Tag), dann reihum */
export function slideIndex(count: number, day: number, elapsedMs: number): number {
  if (count <= 0) return -1;
  const step = Math.max(0, Math.floor(elapsedMs / SLIDE_MS));
  return ((((day % count) + count) % count) + step) % count;
}
