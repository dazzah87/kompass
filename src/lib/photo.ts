import { squareCrop } from '../../shared/image';

/** Foto im Browser quadratisch zuschneiden und verkleinern (spart Speicher, laedt schnell am iPad). */
export async function preparePhoto(file: File, size = 320): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode(); // Safari kann auch HEIC-Fotos vom iPhone dekodieren
    const { sx, sy, size: s } = squareCrop(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d')!.drawImage(img, sx, sy, s, s, 0, 0, size, size);
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Foto konnte nicht verarbeitet werden'))), 'image/jpeg', 0.85));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const photoUrl = (id: string, version: string) => `/api/members/${id}/photo?v=${encodeURIComponent(version)}`;
