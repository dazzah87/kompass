// Senderlogo füllt den Knopf: Hintergrund = Farbe der Logo-Ecke (z. B. das Blau von rbb24), quadratische Logos füllen
// den Kreis ganz aus, breite stehen verkleinert davor. Durchsichtige Ecke ⇒ weiß. Nur eigene Bilder (/api/home/logo).

export interface LogoFill { bg: string; square: boolean }

/** Farbe aus RGBA einer Ecke; fast durchsichtig ⇒ null (bleibt weiß) */
export function cornerColor(px: ArrayLike<number>): string | null {
  if ((px[3] ?? 0) < 200) return null;
  return `rgb(${px[0]} ${px[1]} ${px[2]})`;
}

/** Ein Logo ist „quadratisch“, wenn Breite und Höhe höchstens 10 % auseinanderliegen */
export const isSquare = (w: number, h: number) => w > 0 && h > 0 && Math.abs(w - h) / Math.max(w, h) <= 0.1;

export function logoFill(img: HTMLImageElement): LogoFill {
  let bg: string | null = null;
  try {
    const c = document.createElement('canvas');
    c.width = 1; c.height = 1;
    const ctx = c.getContext('2d');
    if (ctx) { ctx.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1); bg = cornerColor(ctx.getImageData(0, 0, 1, 1).data); }
  } catch { /* Bild nicht lesbar: weiß lassen */ }
  return { bg: bg ?? '#ffffff', square: isSquare(img.naturalWidth, img.naturalHeight) };
}
