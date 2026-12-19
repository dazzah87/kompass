import { ALBUM_EDGE } from '../../shared/album';
import { squareCrop, type Crop } from '../../shared/image';

/** Fehler mit Text fuer die Familie (kein Fachjargon) – wird im Foto-Bereich so angezeigt */
export class PhotoError extends Error {}

/** Ein geladenes Foto: Bild fuer Vorschau und Zuschnitt; `url` ist eine blob:-Adresse, nach Gebrauch `close()` */
export type LoadedPhoto = { img: HTMLImageElement; url: string; close: () => void };

/** Foto im Browser oeffnen. Groesse egal (Handyfotos haben oft 3–10 MB) – hochgeladen wird nur der kleine Zuschnitt. */
export async function loadPhoto(file: File): Promise<LoadedPhoto> {
  if (file.type && !file.type.startsWith('image/')) throw new PhotoError('Das ist kein Foto. Bitte ein Bild (JPG, PNG oder HEIC) wählen.');
  const url = URL.createObjectURL(file);
  const close = () => URL.revokeObjectURL(url);
  try {
    const img = new Image();
    img.src = url;
    await img.decode(); // Safari kann auch HEIC-Fotos vom iPhone dekodieren
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('leer');
    return { img, url, close };
  } catch {
    close();
    throw new PhotoError('Dieses Foto lässt sich nicht öffnen. Bitte ein anderes Bild (JPG, PNG oder HEIC) wählen.');
  }
}

/** Gewaehlten Ausschnitt quadratisch auf `size` Pixel verkleinern (spart Speicher, laedt schnell am iPad). */
export async function cropPhoto(img: HTMLImageElement, crop: Crop, size = 320): Promise<Blob> {
  const { sx, sy, size: s } = squareCrop(img.naturalWidth, img.naturalHeight, crop);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoError('Das Foto konnte nicht verkleinert werden. Bitte noch einmal versuchen.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, s, s, 0, 0, size, size);
  return new Promise<Blob>((res, rej) =>
    canvas.toBlob(
      (b) => (b ? res(b) : rej(new PhotoError('Das Foto konnte nicht verkleinert werden. Bitte noch einmal versuchen.'))),
      'image/jpeg',
      0.85,
    ),
  );
}

/** Ganzes Foto (nicht zugeschnitten) auf höchstens `edge` Pixel an der längsten Seite verkleinern – für die Diashow */
export async function shrinkPhoto(img: HTMLImageElement, edge = ALBUM_EDGE): Promise<Blob> {
  const k = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * k);
  canvas.height = Math.round(img.naturalHeight * k);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoError('Das Foto konnte nicht verkleinert werden. Bitte noch einmal versuchen.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((res, rej) =>
    canvas.toBlob(
      (b) => (b ? res(b) : rej(new PhotoError('Das Foto konnte nicht verkleinert werden. Bitte noch einmal versuchen.'))),
      'image/jpeg',
      0.82,
    ),
  );
}

export const albumUrl = (id: string) => `/api/album/${encodeURIComponent(id)}`;
export const photoUrl = (id: string, version: string) => `/api/members/${id}/photo?v=${encodeURIComponent(version)}`;
