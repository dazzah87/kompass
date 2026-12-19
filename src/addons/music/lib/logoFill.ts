// Senderlogo füllt den Knopf: Hintergrund = Farbe der Logo-Ecke (z. B. das Blau von rbb24), quadratische Logos füllen
// den Kreis ganz aus, breite stehen verkleinert davor. Durchsichtige Ecke ⇒ weiß. Nur eigene Bilder (/api/home/logo).

export interface LogoFill {
  bg: string;
  square: boolean;
}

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
    c.width = 1;
    c.height = 1;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
      bg = cornerColor(ctx.getImageData(0, 0, 1, 1).data);
    }
  } catch {
    /* Bild nicht lesbar: weiß lassen */
  }
  return { bg: bg ?? '#ffffff', square: isSquare(img.naturalWidth, img.naturalHeight) };
}

/** Farbe für den Hintergrund der Bühne: Mittel aus dem Bild, kräftige Bildpunkte zählen mehr. Fast Weiß, fast Schwarz und
 *  Durchsichtiges zählen nicht (sonst wäre jedes Logo auf Weiß nur grau). Nichts übrig (z. B. reines Schwarz-Weiß) ⇒ null. */
export function tintOf(px: ArrayLike<number>): string | null {
  let r = 0,
    g = 0,
    b = 0,
    w = 0;
  for (let i = 0; i + 3 < px.length; i += 4) {
    const [R, G, B, A] = [px[i]!, px[i + 1]!, px[i + 2]!, px[i + 3]!];
    const max = Math.max(R, G, B),
      min = Math.min(R, G, B);
    if (A < 200 || max < 24 || min > 232) continue;
    const weight = 1 + (max - min) / 32;
    r += R * weight;
    g += G * weight;
    b += B * weight;
    w += weight;
  }
  return w ? `rgb(${Math.round(r / w)} ${Math.round(g / w)} ${Math.round(b / w)})` : null;
}

/** tintOf für ein geladenes Bild (verkleinert auf 16×16). Nur eigene Bilder (Logo, Plex-Cover über Kompass). */
export function imageTint(img: HTMLImageElement): string | null {
  try {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 16, 16);
    return tintOf(ctx.getImageData(0, 0, 16, 16).data);
  } catch {
    return null; // Bild nicht lesbar: ohne Farbe
  }
}
