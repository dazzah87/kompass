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

/** Quadratischer Ausschnitt aus der Bildmitte (fuer runde Avatare) */
export function squareCrop(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.min(width, height);
  return { sx: Math.round((width - size) / 2), sy: Math.round((height - size) / 2), size };
}
