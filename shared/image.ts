// Bilder pruefen (Server) und zuschneiden (App) – rein, ohne DOM/Node.

export type ImageType = 'jpg' | 'png' | 'webp';
export const IMAGE_MIME: Record<ImageType, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

/** Erkennt das Format an den ersten Bytes ("Magic Bytes") – der Dateiname/Content-Type allein ist nicht vertrauenswuerdig. */
export function imageType(b: Uint8Array): ImageType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'png';
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  return null;
}

/** Ausschnitt beim Zuschneiden: Mittelpunkt (in Bildpixeln) und Vergroesserung (1 = groesstes Quadrat) */
export type Crop = { cx: number; cy: number; zoom: number };
export const MAX_ZOOM = 4;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** Haelt den Ausschnitt im Bild: Zoom 1…MAX_ZOOM, Quadrat ragt nie ueber den Rand. */
export function clampCrop(width: number, height: number, c: Crop): Crop {
  const zoom = clamp(Number.isFinite(c.zoom) ? c.zoom : 1, 1, MAX_ZOOM);
  const half = Math.min(width, height) / zoom / 2;
  return { zoom, cx: clamp(c.cx, half, width - half), cy: clamp(c.cy, half, height - half) };
}

/** Quadratischer Ausschnitt (fuer runde Avatare); ohne Angabe aus der Bildmitte */
export function squareCrop(
  width: number,
  height: number,
  crop: Crop = { cx: width / 2, cy: height / 2, zoom: 1 },
): { sx: number; sy: number; size: number } {
  const { cx, cy, zoom } = clampCrop(width, height, crop);
  const size = Math.min(width, height) / zoom;
  return { sx: Math.round(cx - size / 2), sy: Math.round(cy - size / 2), size: Math.round(size) };
}
